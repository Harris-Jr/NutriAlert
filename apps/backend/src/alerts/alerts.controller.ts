import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Parser from 'rss-parser';
import { assertPublicHttpsUrl, safeFetchText, UnsafeUrlError } from '../common/safe-fetch.js';
import { z } from 'zod';
import {
  alertFeedSchema,
  alertSchema,
  STAFF_ROLES,
  VERIFIER_ROLES,
  type AlertDto,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CurrentUser, Lang, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';
import { langFilter, pick } from '../translations/pick.js';
import { ContentModule } from '../content/content.controller.js';
import { ContentService } from '../content/content.service.js';
import { TranslationsService } from '../translations/translations.service.js';
import { env } from '../config/env.js';
import type { Alert, AlertTranslation } from '../generated/prisma/client.js';

const toDto = (a: Alert & { translations: AlertTranslation[] }, lang: string): AlertDto | null => {
  const p = pick(a.translations, lang);
  if (!p) return null;
  return {
    id: a.id,
    kind: a.kind,
    severity: a.severity,
    title: p.t.title,
    body: p.t.body,
    sourceName: a.sourceName,
    sourceUrl: a.sourceUrl,
    issuedAt: a.issuedAt.toISOString(),
    expiresAt: a.expiresAt?.toISOString() ?? null,
    productName: a.productName,
    batchInfo: a.batchInfo,
    region: a.region,
    verifiedOfficial: a.kind === 'OFFICIAL',
    lang: p.lang,
    fallback: p.fallback,
  };
};

async function checkFeedUrl(url: string) {
  try {
    await assertPublicHttpsUrl(url);
  } catch (e) {
    if (e instanceof UnsafeUrlError) throw new BadRequestException(e.message);
    throw e;
  }
}

/* ───────────── Official feed collector ───────────── */

@Injectable()
export class FeedsService {
  private readonly log = new Logger('AlertFeeds');
  private readonly parser = new Parser({ timeout: 15_000 });

  constructor(private readonly prisma: PrismaService) {}

  @Cron(env.ALERT_FEED_CRON, { name: 'alert-feeds', disabled: env.NODE_ENV === 'test' })
  async scheduled() {
    await this.fetchAll();
  }

  /** Pull every enabled feed. New items go to the review queue — never straight to users. */
  async fetchAll() {
    const feeds = await this.prisma.alertFeed.findMany({ where: { enabled: true } });
    let added = 0;
    for (const feed of feeds) {
      try {
        // Checked on every fetch too, in case the name now resolves somewhere private.
        const parsed = await this.parser.parseString(await safeFetchText(feed.url));
        for (const item of parsed.items.slice(0, 50)) {
          const externalId = item.guid || item.link || item.title;
          if (!externalId || !item.title) continue;
          const exists = await this.prisma.alertImport.findUnique({ where: { feedId_externalId: { feedId: feed.id, externalId } } });
          if (exists) continue;
          await this.prisma.alertImport.create({
            data: {
              feedId: feed.id,
              externalId,
              title: item.title.slice(0, 300),
              summary: (item.contentSnippet || item.summary || '').slice(0, 2000) || null,
              url: item.link ?? null,
              publishedAt: item.isoDate ? new Date(item.isoDate) : null,
            },
          });
          added++;
        }
        await this.prisma.alertFeed.update({ where: { id: feed.id }, data: { lastFetchedAt: new Date(), lastError: null } });
      } catch (e) {
        this.log.warn(`Feed ${feed.name} failed: ${(e as Error).message}`);
        await this.prisma.alertFeed.update({ where: { id: feed.id }, data: { lastFetchedAt: new Date(), lastError: (e as Error).message.slice(0, 500) } });
      }
    }
    return { added };
  }
}

/* ───────────── Public ───────────── */

@Controller('alerts')
export class AlertsController {
  constructor(private readonly prisma: PrismaService) {}

  @Public() @Get()
  async list(@Lang() lang: string, @Query('kind') kind?: string) {
    const alerts = await this.prisma.alert.findMany({
      where: {
        status: 'PUBLISHED',
        kind: kind === 'OFFICIAL' || kind === 'EDUCATIONAL' ? kind : undefined,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: [{ issuedAt: 'desc' }],
      take: 50,
      include: { translations: langFilter(lang) },
    });
    return alerts.map((a) => toDto(a, lang)).filter(Boolean);
  }

  @Public() @Get(':id')
  async get(@Param('id') id: string, @Lang() lang: string) {
    const a = await this.prisma.alert.findFirst({ where: { id, status: 'PUBLISHED' }, include: { translations: langFilter(lang) } });
    const dto = a && toDto(a, lang);
    if (!dto) throw new NotFoundException();
    return dto;
  }
}

/* ───────────── Admin ───────────── */

@Controller('admin')
@Roles(...STAFF_ROLES)
export class AlertsAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
    private readonly push: NotificationsService,
    private readonly feeds: FeedsService,
  ) {}

  @Get('alerts')
  async list(@Query() q: { page?: string; pageSize?: string; status?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'].includes(q.status ?? '') ? { status: q.status as 'DRAFT' } : undefined;
    const [items, total] = await Promise.all([
      this.prisma.alert.findMany({ where, skip, take, orderBy: { issuedAt: 'desc' }, include: { translations: true } }),
      this.prisma.alert.count({ where }),
    ]);
    return {
      items: items.map((a) => ({
        ...a,
        title: a.translations.find((t) => t.languageCode === 'en')?.title ?? '(untitled)',
        languages: TranslationsService.statusMap(a.translations),
        translations: undefined,
      })),
      total,
      page,
      pageSize,
    };
  }

  @Get('alerts/:id')
  async get(@Param('id') id: string) {
    const a = await this.prisma.alert.findUnique({ where: { id } });
    if (!a) throw new NotFoundException();
    return a;
  }

  @Roles('EDITOR', 'REVIEWER') @Post('alerts')
  async create(
    @Body(zod(alertSchema.extend({ title: z.string().min(3), body: z.string().min(3) }))) b: z.infer<typeof alertSchema> & { title: string; body: string },
    @CurrentUser() u: RequestUser,
  ) {
    const { title, body, ...data } = b;
    if (data.kind === 'OFFICIAL' && !data.sourceName) throw new BadRequestException('Official alerts must name their source');
    const a = await this.prisma.alert.create({
      data: { ...data, createdById: u.id, translations: { create: { languageCode: 'en', title, body, translatedById: u.id } } },
    });
    await this.audit.record(u.id, 'alert.create', 'alert', a.id);
    return a;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch('alerts/:id')
  async update(@Param('id') id: string, @Body(zod(alertSchema.partial())) b: Partial<z.infer<typeof alertSchema>>, @CurrentUser() u: RequestUser) {
    const a = await this.prisma.alert.update({ where: { id }, data: b });
    await this.audit.record(u.id, 'alert.update', 'alert', id);
    return a;
  }

  /** Publish (requires verified English). WARNING/CRITICAL alerts are pushed to devices once. */
  @Roles(...VERIFIER_ROLES) @Post('alerts/:id/publish')
  async publish(@Param('id') id: string, @Body(zod(z.object({ notify: z.boolean().default(true) }))) b: { notify: boolean }, @CurrentUser() u: RequestUser) {
    await this.content.assertPublishable('alert', id);
    const a = await this.prisma.alert.update({
      where: { id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
      include: { translations: { where: { status: 'VERIFIED' } } },
    });
    let pushed = 0;
    if (b.notify && a.severity !== 'INFO' && !a.pushSentAt) {
      const r = await this.push.broadcast((lang) => {
        const t = a.translations.find((x) => x.languageCode === lang) ?? a.translations.find((x) => x.languageCode === 'en')!;
        return { title: t.title, body: t.body.slice(0, 180), url: `/alert/${a.id}`, data: { alertId: a.id } };
      });
      pushed = r.sent;
      await this.prisma.alert.update({ where: { id }, data: { pushSentAt: new Date() } });
    }
    await this.audit.record(u.id, 'alert.publish', 'alert', id, { pushed });
    return { ...a, pushed };
  }

  @Roles('EDITOR', 'REVIEWER') @Post('alerts/:id/status')
  async setStatus(@Param('id') id: string, @Body(zod(z.object({ status: z.enum(['DRAFT', 'IN_REVIEW', 'ARCHIVED']) }))) b: { status: 'DRAFT' | 'IN_REVIEW' | 'ARCHIVED' }, @CurrentUser() u: RequestUser) {
    const a = await this.prisma.alert.update({ where: { id }, data: { status: b.status } });
    await this.audit.record(u.id, `alert.${b.status.toLowerCase()}`, 'alert', id);
    return a;
  }

  @Roles('ADMIN') @Delete('alerts/:id')
  async remove(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.alert.delete({ where: { id } });
    await this.audit.record(u.id, 'alert.delete', 'alert', id);
    return { ok: true };
  }

  /* Feeds */
  @Get('alert-feeds')
  feedsList() {
    return this.prisma.alertFeed.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { imports: { where: { status: 'PENDING' } } } } } });
  }

  @Roles('ADMIN') @Post('alert-feeds')
  async addFeed(@Body(zod(alertFeedSchema)) b: z.infer<typeof alertFeedSchema>, @CurrentUser() u: RequestUser) {
    await checkFeedUrl(b.url);
    const f = await this.prisma.alertFeed.create({ data: b });
    await this.audit.record(u.id, 'feed.create', 'alertFeed', f.id, { url: b.url });
    return f;
  }

  @Roles('ADMIN') @Patch('alert-feeds/:id')
  async updateFeed(@Param('id') id: string, @Body(zod(alertFeedSchema.partial())) b: Partial<z.infer<typeof alertFeedSchema>>) {
    if (b.url) await checkFeedUrl(b.url);
    return this.prisma.alertFeed.update({ where: { id }, data: b });
  }

  @Roles('ADMIN') @Delete('alert-feeds/:id')
  async removeFeed(@Param('id') id: string) {
    await this.prisma.alertFeed.delete({ where: { id } });
    return { ok: true };
  }

  @Roles('EDITOR', 'REVIEWER') @Post('alert-feeds/fetch')
  fetchNow() {
    return this.feeds.fetchAll();
  }

  /* Import queue */
  @Get('alert-imports')
  imports(@Query('status') status = 'PENDING') {
    return this.prisma.alertImport.findMany({
      where: { status: ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? (status as 'PENDING') : 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { feed: { select: { name: true } } },
    });
  }

  /** Turns a feed item into a DRAFT official alert (source + date prefilled). It still needs verification. */
  @Roles('EDITOR', 'REVIEWER') @Post('alert-imports/:id/approve')
  async approve(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    const imp = await this.prisma.alertImport.findUnique({ where: { id }, include: { feed: true } });
    if (!imp) throw new NotFoundException();
    if (imp.status !== 'PENDING') throw new BadRequestException('Already reviewed');
    const alert = await this.prisma.alert.create({
      data: {
        kind: 'OFFICIAL',
        severity: 'WARNING',
        sourceName: imp.feed.name,
        sourceUrl: imp.url,
        issuedAt: imp.publishedAt ?? new Date(),
        createdById: u.id,
        translations: {
          create: { languageCode: 'en', title: imp.title, body: imp.summary || imp.title, translatedById: u.id },
        },
      },
    });
    await this.prisma.alertImport.update({ where: { id }, data: { status: 'APPROVED', reviewedById: u.id, alertId: alert.id } });
    await this.audit.record(u.id, 'alert.import_approve', 'alert', alert.id, { importId: id });
    return alert;
  }

  @Roles('EDITOR', 'REVIEWER') @Post('alert-imports/:id/reject')
  async rejectImport(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.alertImport.update({ where: { id }, data: { status: 'REJECTED', reviewedById: u.id } });
    return { ok: true };
  }
}

@Module({
  imports: [ContentModule],
  controllers: [AlertsController, AlertsAdminController],
  providers: [FeedsService],
})
export class AlertsModule {}

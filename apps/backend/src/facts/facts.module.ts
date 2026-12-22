import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  CONTENT_STATUSES,
  FACT_KINDS,
  factSchema,
  STAFF_ROLES,
  VERIFIER_ROLES,
  type FactDto,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Lang, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';
import { langFilter, pick } from '../translations/pick.js';
import { TranslationsService } from '../translations/translations.service.js';
import { ContentModule } from '../content/content.controller.js';
import { ContentService, toSourceRef } from '../content/content.service.js';
import type { Prisma } from '../generated/prisma/client.js';

type Kind = (typeof FACT_KINDS)[number];
const isKind = (k?: string): k is Kind => (FACT_KINDS as readonly string[]).includes(k ?? '');

const publicInclude = (lang: string) => ({
  translations: langFilter(lang),
  sources: { include: { source: true } },
});
type FactWithText = Prisma.FactGetPayload<{ include: ReturnType<typeof publicInclude> }>;

function toDto(f: FactWithText, lang: string): FactDto | null {
  const p = pick(f.translations, lang);
  if (!p) return null;
  return {
    id: f.id,
    slug: f.slug,
    kind: f.kind,
    verdict: f.verdict,
    context: f.context,
    topic: f.topic,
    audience: f.audience,
    title: p.t.title,
    body: p.t.body,
    detail: p.t.detail,
    sources: f.sources.map((s) => toSourceRef(s.source, s.section)),
    verifiedAt: p.t.verifiedAt?.toISOString() ?? null,
    lang: p.lang,
    fallback: p.fallback,
  };
}

/* ───────────── Public ───────────── */

@Controller('facts')
export class FactsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Published cards, newest first. Paged so the app (and reminders) can walk the whole set. */
  @Public() @Get()
  async list(
    @Lang() lang: string,
    @Query() q: { kind?: string; audience?: string; page?: string; pageSize?: string },
  ) {
    const { skip, take, page, pageSize } = pageParams({ page: q.page, pageSize: q.pageSize ?? '30' });
    const where: Prisma.FactWhereInput = {
      status: 'PUBLISHED',
      kind: isKind(q.kind) ? q.kind : undefined,
      audience: q.audience || undefined,
    };
    const [rows, total] = await Promise.all([
      this.prisma.fact.findMany({ where, skip, take, orderBy: [{ publishedAt: 'desc' }, { slug: 'asc' }], include: publicInclude(lang) }),
      this.prisma.fact.count({ where }),
    ]);
    return { items: rows.flatMap((f) => toDto(f, lang) ?? []), total, page, pageSize };
  }

  /**
   * One "Did you know?" and one "Myth Buster" for today. The choice is fixed for
   * the whole day and steps through every published card before repeating.
   */
  @Public() @Get('today')
  async today(@Lang() lang: string, @Query('day') dayParam?: string) {
    const day = Number.isInteger(Number(dayParam)) && dayParam ? Number(dayParam) : Math.floor(Date.now() / 86_400_000);
    const out: Record<string, FactDto | null> = {};
    for (const kind of FACT_KINDS) {
      const ids = await this.prisma.fact.findMany({
        where: { status: 'PUBLISHED', kind },
        select: { id: true },
        orderBy: { slug: 'asc' },
      });
      if (!ids.length) {
        out[kind] = null;
        continue;
      }
      const f = await this.prisma.fact.findUnique({ where: { id: ids[day % ids.length].id }, include: publicInclude(lang) });
      out[kind] = f ? toDto(f, lang) : null;
    }
    return { didYouKnow: out.DID_YOU_KNOW, mythBuster: out.MYTH_BUSTER };
  }

  @Public() @Get(':slug')
  async one(@Param('slug') slug: string, @Lang() lang: string) {
    const f = await this.prisma.fact.findFirst({ where: { slug, status: 'PUBLISHED' }, include: publicInclude(lang) });
    const dto = f && toDto(f, lang);
    if (!dto) throw new NotFoundException('Card not found');
    return dto;
  }
}

/* ───────────── Admin ───────────── */

const textSchema = z.object({
  title: z.string().trim().min(5),
  body: z.string().trim().min(10),
  detail: z.string().trim().optional().nullable(),
});
const bulkSchema = z.object({
  ids: z.array(z.string()).min(1).max(200),
  action: z.enum(['approve', 'in_review', 'archive']),
});

@Controller('admin/facts')
@Roles(...STAFF_ROLES)
export class FactsAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
  ) {}

  @Get()
  async list(@Query() q: { page?: string; pageSize?: string; status?: string; kind?: string; origin?: string; q?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where: Prisma.FactWhereInput = {
      status: (CONTENT_STATUSES as readonly string[]).includes(q.status ?? '') ? (q.status as 'DRAFT') : undefined,
      kind: isKind(q.kind) ? q.kind : undefined,
      origin: q.origin || undefined,
      ...(q.q
        ? {
            OR: [
              { translations: { some: { languageCode: 'en', title: { contains: q.q, mode: 'insensitive' } } } },
              { topic: { contains: q.q, mode: 'insensitive' } },
              { context: { contains: q.q, mode: 'insensitive' } },
              { refCode: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.fact.findMany({
        where,
        skip,
        take,
        orderBy: [{ updatedAt: 'desc' }, { slug: 'asc' }],
        include: { translations: true, _count: { select: { sources: true } } },
      }),
      this.prisma.fact.count({ where }),
    ]);
    return {
      items: items.map((f) => ({
        id: f.id,
        slug: f.slug,
        kind: f.kind,
        verdict: f.verdict,
        context: f.context,
        topic: f.topic,
        refCode: f.refCode,
        origin: f.origin,
        status: f.status,
        updatedAt: f.updatedAt,
        sourceCount: f._count.sources,
        title: f.translations.find((t) => t.languageCode === 'en')?.title ?? f.slug,
        languages: TranslationsService.statusMap(f.translations),
      })),
      total,
      page,
      pageSize,
    };
  }

  @Get(':id')
  async one(@Param('id') id: string) {
    const f = await this.prisma.fact.findUnique({ where: { id }, include: { sources: true } });
    if (!f) throw new NotFoundException();
    return f;
  }

  @Roles('EDITOR', 'REVIEWER') @Post()
  async create(
    @Body(zod(factSchema.extend(textSchema.shape))) b: z.infer<typeof factSchema> & z.infer<typeof textSchema>,
    @CurrentUser() u: RequestUser,
  ) {
    const { title, body, detail, sources, ...meta } = b;
    const f = await this.prisma.fact.create({
      data: {
        ...meta,
        origin: 'STAFF',
        createdById: u.id,
        sources: { create: sources.map((s) => ({ sourceId: s.sourceId, section: s.section })) },
        translations: { create: { languageCode: 'en', title, body, detail, translatedById: u.id } },
      },
    });
    await this.audit.record(u.id, 'fact.create', 'fact', f.id);
    return f;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body(zod(factSchema.partial())) b: Partial<z.infer<typeof factSchema>>,
    @CurrentUser() u: RequestUser,
  ) {
    const { sources, ...rest } = b;
    const f = await this.prisma.$transaction(async (tx) => {
      if (sources) {
        await tx.factSource.deleteMany({ where: { factId: id } });
        await tx.factSource.createMany({ data: sources.map((s) => ({ factId: id, sourceId: s.sourceId, section: s.section })) });
      }
      return tx.fact.update({ where: { id }, data: rest });
    });
    await this.audit.record(u.id, 'fact.update', 'fact', id);
    return f;
  }

  @Roles(...VERIFIER_ROLES) @Post(':id/publish') @HttpCode(200)
  async publish(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.content.assertPublishable('fact', id);
    await this.assertSourced([id]);
    const f = await this.prisma.fact.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    await this.audit.record(u.id, 'fact.publish', 'fact', id);
    return f;
  }

  @Roles('EDITOR', 'REVIEWER') @Post(':id/status') @HttpCode(200)
  async setStatus(
    @Param('id') id: string,
    @Body(zod(z.object({ status: z.enum(['DRAFT', 'IN_REVIEW', 'ARCHIVED']) }))) b: { status: 'DRAFT' | 'IN_REVIEW' | 'ARCHIVED' },
    @CurrentUser() u: RequestUser,
  ) {
    const f = await this.prisma.fact.update({ where: { id }, data: { status: b.status } });
    await this.audit.record(u.id, `fact.${b.status.toLowerCase()}`, 'fact', id);
    return f;
  }

  /**
   * Reviewer bulk actions for the seeded evidence bank. "approve" verifies the
   * English text and publishes in one step, and is recorded per card in the
   * activity log under the reviewer's name.
   */
  @Roles(...VERIFIER_ROLES) @Post('bulk') @HttpCode(200)
  async bulk(@Body(zod(bulkSchema)) b: z.infer<typeof bulkSchema>, @CurrentUser() u: RequestUser) {
    if (b.action === 'approve') {
      await this.assertSourced(b.ids);
      const now = new Date();
      await this.prisma.$transaction([
        this.prisma.factTranslation.updateMany({
          where: { factId: { in: b.ids }, languageCode: 'en' },
          data: { status: 'VERIFIED', verifiedById: u.id, verifiedAt: now },
        }),
        this.prisma.fact.updateMany({ where: { id: { in: b.ids } }, data: { status: 'PUBLISHED', publishedAt: now } }),
      ]);
    } else {
      await this.prisma.fact.updateMany({
        where: { id: { in: b.ids } },
        data: { status: b.action === 'archive' ? 'ARCHIVED' : 'IN_REVIEW' },
      });
    }
    for (const id of b.ids) await this.audit.record(u.id, `fact.${b.action}`, 'fact', id, { bulk: true });
    return { ok: true, count: b.ids.length };
  }

  @Roles('ADMIN') @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.fact.delete({ where: { id } });
    await this.audit.record(u.id, 'fact.delete', 'fact', id);
    return { ok: true };
  }

  /** Every published card must cite at least one source. */
  private async assertSourced(ids: string[]) {
    const unsourced = await this.prisma.fact.count({ where: { id: { in: ids }, sources: { none: {} } } });
    if (unsourced) throw new BadRequestException(`${unsourced} card(s) have no source yet. Add a source before publishing.`);
  }
}

@Module({
  imports: [ContentModule],
  controllers: [FactsController, FactsAdminController],
})
export class FactsModule {}

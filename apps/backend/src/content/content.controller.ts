import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  Patch,
  Put,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  articleSchema,
  categorySchema,
  CONTENT_STATUSES,
  sourceSchema,
  STAFF_ROLES,
  VERIFIER_ROLES,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Lang, OptionalAuth, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { pageParams } from '../common/util.js';
import { ContentService } from './content.service.js';
import { TranslationsService } from '../translations/translations.service.js';

/* ───────────── Public ───────────── */

@Controller()
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly prisma: PrismaService,
  ) {}

  @Public() @Get('categories')
  categories(@Lang() lang: string) {
    return this.content.categories(lang);
  }

  @OptionalAuth() @Get('articles')
  articles(
    @Lang() lang: string,
    @Query('categoryId') categoryId: string | undefined,
    @Query('q') q: string | undefined,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.content.articles(lang, { categoryId, q, userId: user?.id });
  }

  @Public() @Get('articles/:slug')
  article(@Param('slug') slug: string, @Lang() lang: string) {
    return this.content.article(slug, lang);
  }

  @Post('articles/:id/read') @HttpCode(200)
  markRead(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.content.markRead(user.id, id);
  }

  @Public() @Get('sources')
  sources() {
    return this.prisma.source.findMany({ orderBy: [{ type: 'asc' }, { title: 'asc' }] });
  }
}

/* ───────────── Admin ───────────── */

@Controller('admin')
@Roles(...STAFF_ROLES)
export class ContentAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
  ) {}

  /* Sources */
  @Get('sources')
  sources() {
    return this.prisma.source.findMany({ orderBy: { title: 'asc' }, include: { _count: { select: { articles: true, questions: true, foods: true } } } });
  }

  @Roles('EDITOR', 'REVIEWER') @Post('sources')
  async createSource(@Body(zod(sourceSchema)) b: z.infer<typeof sourceSchema>, @CurrentUser() u: RequestUser) {
    const s = await this.prisma.source.create({ data: { ...b, url: b.url || null } });
    await this.audit.record(u.id, 'source.create', 'source', s.id);
    return s;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch('sources/:id')
  updateSource(@Param('id') id: string, @Body(zod(sourceSchema.partial())) b: Partial<z.infer<typeof sourceSchema>>) {
    return this.prisma.source.update({ where: { id }, data: { ...b, url: b.url === '' ? null : b.url } });
  }

  @Roles('ADMIN') @Delete('sources/:id')
  async deleteSource(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.source.delete({ where: { id } });
    await this.audit.record(u.id, 'source.delete', 'source', id);
    return { ok: true };
  }

  /* Categories */
  @Get('categories')
  async categories() {
    const cats = await this.prisma.category.findMany({
      orderBy: { order: 'asc' },
      include: { translations: true, _count: { select: { articles: true, questions: true } } },
    });
    return cats.map((c) => ({
      ...c,
      name: c.translations.find((t) => t.languageCode === 'en')?.name ?? c.slug,
      languages: TranslationsService.statusMap(c.translations),
      translations: undefined,
    }));
  }

  @Roles('EDITOR', 'REVIEWER') @Post('categories')
  async createCategory(
    @Body(zod(categorySchema.extend({ name: z.string().min(2), description: z.string().optional() }))) b: z.infer<typeof categorySchema> & { name: string; description?: string },
    @CurrentUser() u: RequestUser,
  ) {
    const c = await this.prisma.category.create({
      data: {
        slug: b.slug,
        icon: b.icon,
        order: b.order,
        translations: { create: { languageCode: 'en', name: b.name, description: b.description, translatedById: u.id } },
      },
    });
    await this.audit.record(u.id, 'category.create', 'category', c.id);
    return c;
  }

  /** Saves the topic order from the admin's drag-to-reorder list in one step. */
  @Roles('EDITOR', 'REVIEWER') @Put('categories/order')
  async reorderCategories(@Body(zod(z.object({ ids: z.array(z.string()).min(1).max(200) }))) b: { ids: string[] }, @CurrentUser() u: RequestUser) {
    await this.prisma.$transaction(b.ids.map((id, order) => this.prisma.category.update({ where: { id }, data: { order } })));
    await this.audit.record(u.id, 'category.reorder', 'category', b.ids[0], { count: b.ids.length });
    return { ok: true };
  }

  @Roles('EDITOR', 'REVIEWER') @Patch('categories/:id')
  updateCategory(@Param('id') id: string, @Body(zod(categorySchema.partial())) b: Partial<z.infer<typeof categorySchema>>) {
    return this.prisma.category.update({ where: { id }, data: b });
  }

  /* Articles */
  @Get('articles')
  async articles(@Query() q: { page?: string; pageSize?: string; status?: string; categoryId?: string; q?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = {
      status: (CONTENT_STATUSES as readonly string[]).includes(q.status ?? '') ? (q.status as 'DRAFT') : undefined,
      categoryId: q.categoryId || undefined,
      ...(q.q ? { translations: { some: { title: { contains: q.q, mode: 'insensitive' as const } } } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.article.findMany({ where, skip, take, orderBy: { updatedAt: 'desc' }, include: { translations: true } }),
      this.prisma.article.count({ where }),
    ]);
    return {
      items: items.map((a) => ({
        id: a.id,
        slug: a.slug,
        categoryId: a.categoryId,
        status: a.status,
        updatedAt: a.updatedAt,
        publishedAt: a.publishedAt,
        title: a.translations.find((t) => t.languageCode === 'en')?.title ?? a.slug,
        languages: TranslationsService.statusMap(a.translations),
      })),
      total,
      page,
      pageSize,
    };
  }

  @Get('articles/:id')
  async article(@Param('id') id: string) {
    const a = await this.prisma.article.findUnique({ where: { id }, include: { sources: true } });
    if (!a) throw new NotFoundException();
    return a;
  }

  @Roles('EDITOR', 'REVIEWER') @Post('articles')
  async createArticle(
    @Body(zod(articleSchema.extend({ title: z.string().min(3), summary: z.string().min(3), body: z.string().min(3) }))) b: z.infer<typeof articleSchema> & { title: string; summary: string; body: string },
    @CurrentUser() u: RequestUser,
  ) {
    const a = await this.prisma.article.create({
      data: {
        slug: b.slug,
        categoryId: b.categoryId,
        coverImageUrl: b.coverImageUrl,
        readMinutes: b.readMinutes,
        createdById: u.id,
        sources: { create: b.sources.map((s) => ({ sourceId: s.sourceId, section: s.section })) },
        translations: { create: { languageCode: 'en', title: b.title, summary: b.summary, body: b.body, translatedById: u.id } },
      },
    });
    await this.audit.record(u.id, 'article.create', 'article', a.id);
    return a;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch('articles/:id')
  async updateArticle(@Param('id') id: string, @Body(zod(articleSchema.partial())) b: Partial<z.infer<typeof articleSchema>>, @CurrentUser() u: RequestUser) {
    const { sources, ...rest } = b;
    const a = await this.prisma.$transaction(async (tx) => {
      if (sources) {
        await tx.articleSource.deleteMany({ where: { articleId: id } });
        await tx.articleSource.createMany({ data: sources.map((s) => ({ articleId: id, sourceId: s.sourceId, section: s.section })) });
      }
      return tx.article.update({ where: { id }, data: rest });
    });
    await this.audit.record(u.id, 'article.update', 'article', id);
    return a;
  }

  @Roles(...VERIFIER_ROLES) @Post('articles/:id/publish')
  async publish(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.content.assertPublishable('article', id);
    const a = await this.prisma.article.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    await this.audit.record(u.id, 'article.publish', 'article', id);
    return a;
  }

  @Roles('EDITOR', 'REVIEWER') @Post('articles/:id/status')
  async setStatus(@Param('id') id: string, @Body(zod(z.object({ status: z.enum(['DRAFT', 'IN_REVIEW', 'ARCHIVED']) }))) b: { status: 'DRAFT' | 'IN_REVIEW' | 'ARCHIVED' }, @CurrentUser() u: RequestUser) {
    const a = await this.prisma.article.update({ where: { id }, data: { status: b.status } });
    await this.audit.record(u.id, `article.${b.status.toLowerCase()}`, 'article', id);
    return a;
  }

  @Roles('ADMIN') @Delete('articles/:id')
  async deleteArticle(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.article.delete({ where: { id } });
    await this.audit.record(u.id, 'article.delete', 'article', id);
    return { ok: true };
  }
}

@Module({
  controllers: [ContentController, ContentAdminController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ArticleDto, ArticleSummaryDto, CategoryDto, SourceRef } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { langFilter, pick } from '../translations/pick.js';
import type { Source } from '../generated/prisma/client.js';

export const toSourceRef = (s: Source, section?: string | null): SourceRef => ({
  id: s.id,
  title: s.title,
  type: s.type,
  publisher: s.publisher,
  year: s.year,
  url: s.url,
  section: section ?? null,
});

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  async categories(lang: string): Promise<CategoryDto[]> {
    const cats = await this.prisma.category.findMany({
      orderBy: { order: 'asc' },
      include: {
        translations: langFilter(lang),
        _count: {
          select: {
            articles: { where: { status: 'PUBLISHED' } },
            questions: { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });
    return cats.flatMap((c) => {
      const p = pick(c.translations, lang);
      if (!p) return [];
      return [{
        id: c.id,
        slug: c.slug,
        icon: c.icon,
        name: p.t.name,
        description: p.t.description,
        articleCount: c._count.articles,
        questionCount: c._count.questions,
        lang: p.lang,
        fallback: p.fallback,
      }];
    });
  }

  async articles(lang: string, opts: { categoryId?: string; q?: string; userId?: string; take?: number }): Promise<ArticleSummaryDto[]> {
    const articles = await this.prisma.article.findMany({
      where: {
        status: 'PUBLISHED',
        categoryId: opts.categoryId,
        ...(opts.q
          ? { translations: { some: { languageCode: { in: [lang, 'en'] }, OR: [{ title: { contains: opts.q, mode: 'insensitive' } }, { summary: { contains: opts.q, mode: 'insensitive' } }] } } }
          : {}),
      },
      orderBy: { publishedAt: 'desc' },
      take: Math.min(opts.take ?? 50, 100),
      include: {
        translations: langFilter(lang),
        reads: opts.userId ? { where: { userId: opts.userId } } : false,
      },
    });
    return articles.flatMap((a) => {
      const p = pick(a.translations, lang);
      if (!p) return [];
      return [{
        id: a.id,
        slug: a.slug,
        categoryId: a.categoryId,
        coverImageUrl: a.coverImageUrl,
        readMinutes: a.readMinutes,
        title: p.t.title,
        summary: p.t.summary,
        publishedAt: a.publishedAt?.toISOString() ?? null,
        read: opts.userId ? (a.reads as unknown[]).length > 0 : undefined,
        lang: p.lang,
        fallback: p.fallback,
      }];
    });
  }

  async article(slug: string, lang: string): Promise<ArticleDto> {
    const a = await this.prisma.article.findFirst({
      where: { slug, status: 'PUBLISHED' },
      include: { translations: langFilter(lang), sources: { include: { source: true } } },
    });
    const p = a && pick(a.translations, lang);
    if (!a || !p) throw new NotFoundException('Guide not found');
    return {
      id: a.id,
      slug: a.slug,
      categoryId: a.categoryId,
      coverImageUrl: a.coverImageUrl,
      readMinutes: a.readMinutes,
      title: p.t.title,
      summary: p.t.summary,
      body: p.t.body,
      publishedAt: a.publishedAt?.toISOString() ?? null,
      verifiedAt: p.t.verifiedAt?.toISOString() ?? null,
      sources: a.sources.map((s) => toSourceRef(s.source, s.section)),
      lang: p.lang,
      fallback: p.fallback,
    };
  }

  async markRead(userId: string, articleId: string) {
    await this.prisma.articleRead.upsert({
      where: { userId_articleId: { userId, articleId } },
      create: { userId, articleId },
      update: { readAt: new Date() },
    });
    return { ok: true };
  }

  /** Publishing requires a verified English version. */
  async assertPublishable(kind: 'article' | 'question' | 'alert' | 'fact', id: string) {
    const model = { article: 'articleTranslation', question: 'questionTranslation', alert: 'alertTranslation', fact: 'factTranslation' }[kind];
    const key = `${kind}Id`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const en = await (this.prisma as any)[model].findUnique({ where: { [`${key}_languageCode`]: { [key]: id, languageCode: 'en' } } });
    if (!en || en.status !== 'VERIFIED') {
      throw new BadRequestException('The English version must be verified by a reviewer before publishing');
    }
  }
}

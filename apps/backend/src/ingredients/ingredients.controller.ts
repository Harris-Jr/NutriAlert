import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { ingredientSchema, STAFF_ROLES } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { normaliseKey, pageParams } from '../common/util.js';
import { langFilter } from '../translations/pick.js';
import { TranslationsService } from '../translations/translations.service.js';

const E_NUMBER = /\b(?:e|ins)\s?-?(\d{3,4}[a-z]?)\b/i;

@Injectable()
export class IngredientsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Match label ingredient strings to curated entries (by name, synonym or E-number). */
  async match(raws: string[], lang: string) {
    const keys = raws.map((r) => normaliseKey(r));
    const eNums = raws.map((r) => r.match(E_NUMBER)?.[1]?.toUpperCase()).filter(Boolean) as string[];
    const candidates = await this.prisma.ingredient.findMany({
      where: {
        OR: [
          { key: { in: keys } },
          { synonyms: { hasSome: keys } },
          ...(eNums.length ? [{ eNumber: { in: eNums.map((e) => `E${e}`) } }] : []),
        ],
      },
      include: { translations: langFilter(lang), source: true },
    });
    // Second pass: contains-match for compound strings like "sugar (12%)" or "salt, iodised".
    const all = candidates.length < raws.length
      ? await this.prisma.ingredient.findMany({ include: { translations: langFilter(lang), source: true }, take: 2000 })
      : candidates;

    return raws.map((raw, i) => {
      const key = keys[i];
      const e = raw.match(E_NUMBER)?.[1]?.toUpperCase();
      const found =
        candidates.find((c) => c.key === key || c.synonyms.includes(key)) ??
        (e ? candidates.find((c) => c.eNumber === `E${e}`) : undefined) ??
        all.find((c) => [c.key, ...c.synonyms].some((s) => s.length > 3 && new RegExp(`\\b${escapeRe(s)}\\b`).test(key)));
      return { raw, key, ingredient: found ?? null };
    });
  }

  async recordUnknown(keys: string[]) {
    for (const key of keys) {
      if (!key || key.length > 120) continue;
      await this.prisma.unknownIngredient.upsert({
        where: { key },
        create: { key },
        update: { seenCount: { increment: 1 }, lastSeen: new Date() },
      });
    }
  }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Controller('admin/ingredients')
@Roles(...STAFF_ROLES)
export class IngredientsAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(@Query() q: { page?: string; pageSize?: string; q?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = q.q
      ? { OR: [{ key: { contains: q.q.toLowerCase() } }, { eNumber: { equals: q.q.toUpperCase() } }, { synonyms: { has: q.q.toLowerCase() } }] }
      : undefined;
    const [items, total] = await Promise.all([
      this.prisma.ingredient.findMany({ where, skip, take, orderBy: { key: 'asc' }, include: { translations: true } }),
      this.prisma.ingredient.count({ where }),
    ]);
    return {
      items: items.map((i) => ({ ...i, languages: TranslationsService.statusMap(i.translations), translations: undefined })),
      total,
      page,
      pageSize,
    };
  }

  /** Ingredients seen on scans that have no curated explanation yet — a to-do list for editors. */
  @Get('unknown')
  unknown() {
    return this.prisma.unknownIngredient.findMany({ where: { dismissed: false }, orderBy: { seenCount: 'desc' }, take: 200 });
  }

  @Roles('EDITOR', 'REVIEWER') @Post('unknown/:id/dismiss')
  async dismiss(@Param('id') id: string) {
    await this.prisma.unknownIngredient.update({ where: { id }, data: { dismissed: true } });
    return { ok: true };
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const i = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!i) throw new NotFoundException();
    return i;
  }

  @Roles('EDITOR', 'REVIEWER') @Post()
  async create(
    @Body(zod(ingredientSchema.extend({ name: z.string().min(1), purpose: z.string().min(3), relevance: z.string().min(3) }))) b: z.infer<typeof ingredientSchema> & { name: string; purpose: string; relevance: string },
    @CurrentUser() u: RequestUser,
  ) {
    const { name, purpose, relevance, ...data } = b;
    const i = await this.prisma.ingredient.create({
      data: {
        ...data,
        key: normaliseKey(data.key),
        eNumber: data.eNumber?.toUpperCase() || null,
        synonyms: data.synonyms.map(normaliseKey),
        translations: { create: { languageCode: 'en', name, purpose, relevance, translatedById: u.id } },
      },
    });
    await this.prisma.unknownIngredient.updateMany({ where: { key: { in: [i.key, ...i.synonyms] } }, data: { dismissed: true } });
    await this.audit.record(u.id, 'ingredient.create', 'ingredient', i.id);
    return i;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch(':id')
  async update(@Param('id') id: string, @Body(zod(ingredientSchema.partial())) b: Partial<z.infer<typeof ingredientSchema>>, @CurrentUser() u: RequestUser) {
    const i = await this.prisma.ingredient.update({
      where: { id },
      data: {
        ...b,
        key: b.key ? normaliseKey(b.key) : undefined,
        eNumber: b.eNumber === undefined ? undefined : b.eNumber?.toUpperCase() || null,
        synonyms: b.synonyms?.map(normaliseKey),
      },
    });
    await this.audit.record(u.id, 'ingredient.update', 'ingredient', id);
    return i;
  }

  @Roles('ADMIN') @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.ingredient.delete({ where: { id } });
    await this.audit.record(u.id, 'ingredient.delete', 'ingredient', id);
    return { ok: true };
  }
}

@Module({ controllers: [IngredientsAdminController], providers: [IngredientsService], exports: [IngredientsService] })
export class IngredientsModule {}

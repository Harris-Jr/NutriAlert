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
import { foodImportRowSchema, foodSchema, STAFF_ROLES, type FoodMatch } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Lang, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { normaliseKey, pageParams } from '../common/util.js';
import { langFilter, pick } from '../translations/pick.js';
import type { Food, FoodName } from '../generated/prisma/client.js';
import { TranslationsService } from '../translations/translations.service.js';

type FoodWithNames = Food & { names: FoodName[] };

@Injectable()
export class FoodsService {
  constructor(private readonly prisma: PrismaService) {}

  toMatch(f: FoodWithNames, lang: string): FoodMatch {
    return {
      foodId: f.id,
      name: pick(f.names, lang)?.t.name ?? f.code ?? f.id,
      kcalPer100g: f.kcalPer100g,
      defaultPortionG: f.defaultPortionG,
      portionUnits: (f.portionUnits as { label: string; grams: number }[]) ?? [],
    };
  }

  async search(q: string, lang: string, take = 20) {
    const term = q.trim().toLowerCase();
    const foods = await this.prisma.food.findMany({
      where: term
        ? { names: { some: { OR: [{ name: { contains: term, mode: 'insensitive' } }, { aliases: { has: term } }] } } }
        : undefined,
      include: { names: langFilter(lang) },
      take,
      orderBy: { updatedAt: 'desc' },
    });
    return foods.map((f) => this.toMatch(f, lang));
  }

  /** Best match for a name produced by the vision model. */
  async matchByName(name: string, lang: string): Promise<{ match: FoodWithNames | null; alternatives: FoodWithNames[] }> {
    const key = normaliseKey(name);
    const exact = await this.prisma.food.findFirst({
      where: { names: { some: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { aliases: { has: key } }] } } },
      include: { names: langFilter(lang) },
    });
    const words = key.split(' ').filter((w) => w.length > 2).slice(0, 4);
    const fuzzy = words.length
      ? await this.prisma.food.findMany({
          where: { OR: words.map((w) => ({ names: { some: { name: { contains: w, mode: 'insensitive' as const } } } })) },
          include: { names: langFilter(lang) },
          take: 6,
        })
      : [];
    // Rank fuzzy results by the number of shared words.
    const score = (f: FoodWithNames) => {
      const n = normaliseKey(f.names.map((x) => `${x.name} ${x.aliases.join(' ')}`).join(' '));
      return words.filter((w) => n.includes(w)).length;
    };
    const ranked = fuzzy.filter((f) => f.id !== exact?.id).sort((a, b) => score(b) - score(a));
    return { match: exact ?? ranked[0] ?? null, alternatives: (exact ? ranked : ranked.slice(1)).slice(0, 4) };
  }

  /** Names the vision model should prefer (keeps answers aligned to our table). */
  async knownNames(limit = 250): Promise<string[]> {
    const rows = await this.prisma.foodName.findMany({ where: { languageCode: 'en' }, select: { name: true }, take: limit });
    return rows.map((r) => r.name);
  }
}

@Controller()
export class FoodsController {
  constructor(
    private readonly foods: FoodsService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Public() @Get('foods')
  search(@Query('q') q = '', @Lang() lang: string) {
    return this.foods.search(q, lang);
  }

  /* ---------- Admin ---------- */

  @Roles(...STAFF_ROLES) @Get('admin/foods')
  async list(@Query() q: { page?: string; pageSize?: string; q?: string }) {
    const { skip, take, page, pageSize } = pageParams(q);
    const where = q.q ? { names: { some: { name: { contains: q.q, mode: 'insensitive' as const } } } } : undefined;
    const [items, total] = await Promise.all([
      this.prisma.food.findMany({ where, skip, take, orderBy: { updatedAt: 'desc' }, include: { names: true, source: true } }),
      this.prisma.food.count({ where }),
    ]);
    return {
      items: items.map((f) => ({
        ...f,
        name: f.names.find((n) => n.languageCode === 'en')?.name ?? f.code,
        aliases: f.names.find((n) => n.languageCode === 'en')?.aliases ?? [],
        languages: TranslationsService.statusMap(f.names),
        names: undefined,
      })),
      total,
      page,
      pageSize,
    };
  }

  @Roles(...STAFF_ROLES) @Get('admin/foods/:id')
  async get(@Param('id') id: string) {
    const f = await this.prisma.food.findUnique({ where: { id }, include: { names: true } });
    if (!f) throw new NotFoundException();
    return f;
  }

  @Roles('EDITOR', 'REVIEWER') @Post('admin/foods')
  async create(
    @Body(zod(foodSchema.extend({ name: z.string().min(1), aliases: z.array(z.string()).default([]) }))) b: z.infer<typeof foodSchema> & { name: string; aliases: string[] },
    @CurrentUser() u: RequestUser,
  ) {
    const { name, aliases, ...data } = b;
    const f = await this.prisma.food.create({
      data: {
        ...data,
        names: { create: { languageCode: 'en', name, aliases: aliases.map((a) => a.toLowerCase()), translatedById: u.id } },
      },
    });
    await this.audit.record(u.id, 'food.create', 'food', f.id);
    return f;
  }

  @Roles('EDITOR', 'REVIEWER') @Patch('admin/foods/:id')
  async update(@Param('id') id: string, @Body(zod(foodSchema.partial())) b: Partial<z.infer<typeof foodSchema>>, @CurrentUser() u: RequestUser) {
    const f = await this.prisma.food.update({ where: { id }, data: b });
    await this.audit.record(u.id, 'food.update', 'food', id, b);
    return f;
  }

  @Roles('ADMIN') @Delete('admin/foods/:id')
  async remove(@Param('id') id: string, @CurrentUser() u: RequestUser) {
    await this.prisma.food.delete({ where: { id } });
    await this.audit.record(u.id, 'food.delete', 'food', id);
    return { ok: true };
  }

  /** Import rows from the Zambian food composition table (CSV parsed in the admin panel). */
  @Roles('EDITOR', 'REVIEWER') @Post('admin/foods/import')
  async import(
    @Body(zod(z.object({ rows: z.array(z.unknown()).min(1).max(5000), markVerified: z.boolean().default(false) }))) b: { rows: unknown[]; markVerified: boolean },
    @CurrentUser() u: RequestUser,
  ) {
    const sources = await this.prisma.source.findMany();
    const srcByTitle = new Map(sources.map((s) => [s.title.toLowerCase(), s.id]));
    const errors: { row: number; message: string }[] = [];
    let created = 0;
    let updated = 0;
    const verified = b.markVerified && ['REVIEWER', 'ADMIN'].includes(u.role);
    for (const [i, raw] of b.rows.entries()) {
      const p = foodImportRowSchema.safeParse(raw);
      if (!p.success) {
        errors.push({ row: i + 1, message: p.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
        continue;
      }
      const { name, aliases, source, ...data } = p.data;
      const sourceId = source ? srcByTitle.get(source.toLowerCase()) ?? null : data.sourceId ?? null;
      const nameData = {
        name,
        aliases: aliases.map((a) => a.toLowerCase()),
        status: verified ? ('VERIFIED' as const) : ('PENDING_REVIEW' as const),
        translatedById: u.id,
        verifiedById: verified ? u.id : null,
        verifiedAt: verified ? new Date() : null,
      };
      const existing = data.code ? await this.prisma.food.findUnique({ where: { code: data.code } }) : null;
      if (existing) {
        await this.prisma.food.update({ where: { id: existing.id }, data: { ...data, sourceId } });
        await this.prisma.foodName.upsert({
          where: { foodId_languageCode: { foodId: existing.id, languageCode: 'en' } },
          create: { foodId: existing.id, languageCode: 'en', ...nameData },
          update: nameData,
        });
        updated++;
      } else {
        await this.prisma.food.create({ data: { ...data, sourceId, names: { create: { languageCode: 'en', ...nameData } } } });
        created++;
      }
    }
    await this.audit.record(u.id, 'food.import', 'food', undefined, { created, updated, errors: errors.length });
    return { created, updated, errors };
  }
}

@Module({ controllers: [FoodsController], providers: [FoodsService], exports: [FoodsService] })
export class FoodsModule {}

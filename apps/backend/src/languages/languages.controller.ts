import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { BASE_LANGUAGE, reviewDecisionSchema, STAFF_ROLES, UI_STRINGS_EN } from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { AiService } from '../scans/ai/ai.service.js';
import { CurrentUser, Lang, Public, Roles, type RequestUser } from '../common/decorators.js';
import { zod } from '../common/zod.pipe.js';
import { extractJson } from '../common/util.js';

const languageSchema = z.object({
  code: z.string().regex(/^[a-z]{2,8}$/),
  name: z.string().min(2),
  nativeName: z.string().min(2),
  enabled: z.boolean().default(true),
  order: z.number().int().default(0),
});

@Controller()
export class LanguagesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ai: AiService,
  ) {}

  /* ---------- Public ---------- */

  @Public() @Get('languages')
  languages() {
    return this.prisma.language.findMany({ where: { enabled: true }, orderBy: { order: 'asc' } });
  }

  /** Verified interface text for one language; the app merges it over its bundled English. */
  @Public() @Get('ui-strings')
  async uiStrings(@Lang() lang: string) {
    const rows = await this.prisma.uiString.findMany({
      where: { languageCode: lang, status: 'VERIFIED' },
      select: { key: true, value: true, updatedAt: true },
    });
    const version = rows.reduce((m, r) => Math.max(m, r.updatedAt.getTime()), 0);
    return { lang, version, strings: Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  }

  /* ---------- Admin: languages ---------- */

  @Roles(...STAFF_ROLES) @Get('admin/languages')
  allLanguages() {
    return this.prisma.language.findMany({ orderBy: { order: 'asc' } });
  }

  @Roles('ADMIN') @Post('admin/languages')
  async createLanguage(@Body(zod(languageSchema)) body: z.infer<typeof languageSchema>, @CurrentUser() u: RequestUser) {
    const l = await this.prisma.language.create({ data: body });
    await this.audit.record(u.id, 'language.create', 'language', l.code);
    return l;
  }

  @Roles('ADMIN') @Patch('admin/languages/:code')
  updateLanguage(@Param('code') code: string, @Body(zod(languageSchema.partial())) body: Partial<z.infer<typeof languageSchema>>) {
    if (code === BASE_LANGUAGE && body.enabled === false) throw new BadRequestException('English cannot be disabled');
    return this.prisma.language.update({ where: { code }, data: { ...body, code: undefined } });
  }

  /* ---------- Admin: UI strings ---------- */

  /** Grid of every key × language with status. */
  @Roles(...STAFF_ROLES) @Get('admin/ui-strings')
  async allUiStrings(@Query('q') q?: string) {
    const rows = await this.prisma.uiString.findMany({
      where: q ? { OR: [{ key: { contains: q } }, { value: { contains: q, mode: 'insensitive' } }] } : undefined,
      orderBy: [{ key: 'asc' }],
    });
    const keys = new Map<string, Record<string, unknown>>();
    for (const k of Object.keys(UI_STRINGS_EN)) if (!q || k.includes(q)) keys.set(k, {});
    for (const r of rows) {
      const entry = keys.get(r.key) ?? {};
      entry[r.languageCode] = {
        value: r.value,
        status: r.status,
        machineTranslated: r.machineTranslated,
        reviewNote: r.reviewNote,
        translatedById: r.translatedById,
      };
      keys.set(r.key, entry);
    }
    return [...keys.entries()].map(([key, langs]) => ({
      key,
      default: (UI_STRINGS_EN as Record<string, string>)[key] ?? null,
      langs,
    }));
  }

  @Roles('TRANSLATOR', 'EDITOR', 'REVIEWER') @Put('admin/ui-strings/:key/:lang')
  async setUiString(
    @Param('key') key: string,
    @Param('lang') lang: string,
    @Body(zod(z.object({ value: z.string().min(1).max(2000) }))) body: { value: string },
    @CurrentUser() u: RequestUser,
  ) {
    if (lang === BASE_LANGUAGE && u.role === 'TRANSLATOR') throw new ForbiddenException('Translators cannot change English');
    const data = { value: body.value.trim(), status: 'DRAFT' as const, machineTranslated: false, translatedById: u.id, verifiedById: null, verifiedAt: null, reviewNote: null };
    await this.prisma.uiString.upsert({
      where: { key_languageCode: { key, languageCode: lang } },
      create: { key, languageCode: lang, ...data },
      update: data,
    });
    await this.audit.record(u.id, 'ui.edit', 'ui', key, { lang });
    return { ok: true };
  }

  @Roles('TRANSLATOR', 'EDITOR', 'REVIEWER') @Post('admin/ui-strings/:key/:lang/submit')
  async submitUi(@Param('key') key: string, @Param('lang') lang: string) {
    await this.prisma.uiString.update({ where: { key_languageCode: { key, languageCode: lang } }, data: { status: 'PENDING_REVIEW' } });
    return { ok: true };
  }

  @Roles('REVIEWER') @Post('admin/ui-strings/:key/:lang/verify')
  async verifyUi(@Param('key') key: string, @Param('lang') lang: string, @CurrentUser() u: RequestUser) {
    const row = await this.prisma.uiString.findUnique({ where: { key_languageCode: { key, languageCode: lang } } });
    if (!row) throw new NotFoundException();
    if (row.translatedById === u.id && u.role !== 'ADMIN') throw new ForbiddenException('A different reviewer must verify your own text');
    await this.prisma.uiString.update({
      where: { key_languageCode: { key, languageCode: lang } },
      data: { status: 'VERIFIED', verifiedById: u.id, verifiedAt: new Date() },
    });
    await this.audit.record(u.id, 'ui.verify', 'ui', key, { lang });
    return { ok: true };
  }

  @Roles('REVIEWER') @Post('admin/ui-strings/:key/:lang/reject')
  async rejectUi(
    @Param('key') key: string,
    @Param('lang') lang: string,
    @Body(zod(reviewDecisionSchema)) b: { note?: string },
    @CurrentUser() u: RequestUser,
  ) {
    await this.prisma.uiString.update({
      where: { key_languageCode: { key, languageCode: lang } },
      data: { status: 'REJECTED', reviewNote: b.note ?? 'Needs changes' },
    });
    await this.audit.record(u.id, 'ui.reject', 'ui', key, { lang });
    return { ok: true };
  }

  /** Machine-translate every missing UI string for a language (saved as DRAFT, flagged). */
  @Roles('EDITOR', 'REVIEWER') @Post('admin/ui-strings/ai-draft/:lang')
  async aiDraftUi(@Param('lang') lang: string, @CurrentUser() u: RequestUser) {
    const language = await this.prisma.language.findUnique({ where: { code: lang } });
    if (!language || lang === BASE_LANGUAGE) throw new BadRequestException('Choose a target language');
    const existing = new Set(
      (await this.prisma.uiString.findMany({ where: { languageCode: lang }, select: { key: true } })).map((r) => r.key),
    );
    const missing = Object.entries(UI_STRINGS_EN).filter(([k]) => !existing.has(k));
    let created = 0;
    for (let i = 0; i < missing.length; i += 40) {
      const chunk = Object.fromEntries(missing.slice(i, i + 40));
      const raw = await this.ai.complete({
        system: 'You translate mobile app interface text for a Zambian nutrition app. Keep {placeholders} unchanged. Respond with JSON only.',
        prompt: `TASK: TRANSLATE\nTarget language: ${language.name}.\nReturn {"fields": {...}} with the same keys.\nFIELDS:\n${JSON.stringify(chunk)}`,
        maxTokens: 4000,
      });
      const fields = extractJson<{ fields: Record<string, string> }>(raw).fields ?? {};
      for (const [key, value] of Object.entries(fields)) {
        if (!(key in chunk) || typeof value !== 'string') continue;
        await this.prisma.uiString.create({
          data: { key, languageCode: lang, value, status: 'DRAFT', machineTranslated: true, translatedById: u.id },
        });
        created++;
      }
    }
    await this.audit.record(u.id, 'ui.ai_draft', 'ui', lang, { created });
    return { created };
  }
}

@Module({ controllers: [LanguagesController] })
export class LanguagesModule {}

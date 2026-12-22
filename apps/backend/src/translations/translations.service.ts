import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BASE_LANGUAGE,
  TRANSLATABLE_ENTITIES,
  type TranslatableEntity,
  type TranslationRow,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../common/audit.service.js';
import { AiService } from '../scans/ai/ai.service.js';
import type { RequestUser } from '../common/decorators.js';
import { extractJson } from '../common/util.js';

interface EntityDef {
  model: string; // prisma delegate of the translation table
  parentKey: string; // FK column
  parentModel: string; // prisma delegate of the parent
  fields: string[];
  required: string[];
  titleField: string;
  /** Parent has a publish status that must drop back to review when English changes. */
  hasPublishStatus: boolean;
}

const REGISTRY: Record<TranslatableEntity, EntityDef> = {
  article: {
    model: 'articleTranslation',
    parentKey: 'articleId',
    parentModel: 'article',
    fields: ['title', 'summary', 'body'],
    required: ['title', 'summary', 'body'],
    titleField: 'title',
    hasPublishStatus: true,
  },
  category: {
    model: 'categoryTranslation',
    parentKey: 'categoryId',
    parentModel: 'category',
    fields: ['name', 'description'],
    required: ['name'],
    titleField: 'name',
    hasPublishStatus: false,
  },
  question: {
    model: 'questionTranslation',
    parentKey: 'questionId',
    parentModel: 'question',
    fields: ['prompt', 'explanation'],
    required: ['prompt', 'explanation'],
    titleField: 'prompt',
    hasPublishStatus: true,
  },
  alert: {
    model: 'alertTranslation',
    parentKey: 'alertId',
    parentModel: 'alert',
    fields: ['title', 'body'],
    required: ['title', 'body'],
    titleField: 'title',
    hasPublishStatus: true,
  },
  ingredient: {
    model: 'ingredientTranslation',
    parentKey: 'ingredientId',
    parentModel: 'ingredient',
    fields: ['name', 'purpose', 'relevance'],
    required: ['name', 'purpose', 'relevance'],
    titleField: 'name',
    hasPublishStatus: false,
  },
  fact: {
    model: 'factTranslation',
    parentKey: 'factId',
    parentModel: 'fact',
    fields: ['title', 'body', 'detail'],
    required: ['title', 'body'],
    titleField: 'title',
    hasPublishStatus: true,
  },
  food: {
    model: 'foodName',
    parentKey: 'foodId',
    parentModel: 'food',
    fields: ['name', 'aliases'],
    required: ['name'],
    titleField: 'name',
    hasPublishStatus: false,
  },
};

const EDIT_BASE_ROLES = ['EDITOR', 'REVIEWER', 'ADMIN'];
const EDIT_TRANSLATION_ROLES = ['TRANSLATOR', 'EDITOR', 'REVIEWER', 'ADMIN'];
const VERIFY_ROLES = ['REVIEWER', 'ADMIN'];

@Injectable()
export class TranslationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ai: AiService,
  ) {}

  def(entity: string): EntityDef {
    if (!(TRANSLATABLE_ENTITIES as readonly string[]).includes(entity)) {
      throw new BadRequestException(`Unknown entity "${entity}"`);
    }
    return REGISTRY[entity as TranslatableEntity];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private delegate(name: string): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this.prisma as any)[name];
  }

  private where(def: EntityDef, parentId: string, lang: string) {
    return { [`${def.parentKey}_languageCode`]: { [def.parentKey]: parentId, languageCode: lang } };
  }

  private async assertLanguage(lang: string) {
    const l = await this.prisma.language.findUnique({ where: { code: lang } });
    if (!l) throw new BadRequestException(`Language "${lang}" is not configured`);
  }

  /** All language versions of one item (admin editor). */
  async list(entity: string, parentId: string): Promise<TranslationRow[]> {
    const def = this.def(entity);
    const rows = await this.delegate(def.model).findMany({ where: { [def.parentKey]: parentId } });
    const feedback: Record<string, Record<string, string>> = {};
    let optionTexts: Record<string, Record<string, string>> = {};
    if (entity === 'question') optionTexts = await this.questionOptionTexts(parentId, feedback);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return rows.map((r: any) => ({
      languageCode: r.languageCode,
      status: r.status,
      fields: {
        ...Object.fromEntries(def.fields.map((f) => [f, r[f]])),
        ...(entity === 'question'
          ? { feedback: feedback[r.languageCode] ?? {}, options: optionTexts[r.languageCode] ?? {} }
          : {}),
      },
      machineTranslated: r.machineTranslated,
      translatedById: r.translatedById,
      verifiedById: r.verifiedById,
      verifiedAt: r.verifiedAt?.toISOString() ?? null,
      reviewNote: r.reviewNote,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  private async questionOptionTexts(questionId: string, feedback: Record<string, Record<string, string>> = {}) {
    const opts = await this.prisma.questionOption.findMany({
      where: { questionId },
      include: { translations: true },
    });
    const out: Record<string, Record<string, string>> = {};
    for (const o of opts)
      for (const t of o.translations) {
        (out[t.languageCode] ??= {})[o.id] = t.text;
        if (t.feedback) (feedback[t.languageCode] ??= {})[o.id] = t.feedback;
      }
    return out;
  }

  /** Create or edit text. Any edit resets the status to DRAFT (must be re-verified). */
  async upsert(
    entity: string,
    parentId: string,
    lang: string,
    fields: Record<string, unknown>,
    user: RequestUser,
    opts: { machine?: boolean } = {},
  ) {
    const def = this.def(entity);
    await this.assertLanguage(lang);
    const allowed = lang === BASE_LANGUAGE ? EDIT_BASE_ROLES : EDIT_TRANSLATION_ROLES;
    if (!allowed.includes(user.role)) {
      throw new ForbiddenException(
        lang === BASE_LANGUAGE ? 'Only editors can change the English base text' : 'Not allowed to translate',
      );
    }
    const parent = await this.delegate(def.parentModel).findUnique({ where: { id: parentId } });
    if (!parent) throw new NotFoundException();

    const data: Record<string, unknown> = {};
    for (const f of def.fields) {
      if (fields[f] === undefined) continue;
      data[f] =
        f === 'aliases'
          ? (Array.isArray(fields[f]) ? (fields[f] as string[]) : String(fields[f]).split(','))
              .map((a) => a.trim().toLowerCase())
              .filter(Boolean)
          : typeof fields[f] === 'string'
            ? (fields[f] as string).trim()
            : fields[f];
    }
    const existing = await this.delegate(def.model).findUnique({ where: this.where(def, parentId, lang) });
    for (const r of def.required) {
      const v = data[r] ?? existing?.[r];
      if (v === undefined || v === null || v === '') throw new BadRequestException(`"${r}" is required`);
    }

    const meta = {
      status: 'DRAFT',
      machineTranslated: !!opts.machine,
      translatedById: user.id,
      verifiedById: null,
      verifiedAt: null,
      reviewNote: null,
    };
    await this.delegate(def.model).upsert({
      where: this.where(def, parentId, lang),
      create: {
        [def.parentKey]: parentId,
        languageCode: lang,
        ...def.fields.reduce((a, f) => ({ ...a, [f]: f === 'aliases' ? [] : '' }), {}),
        ...data,
        ...meta,
      },
      update: { ...data, ...meta },
    });

    if (entity === 'question' && fields.options && typeof fields.options === 'object') {
      const valid = new Set(
        (await this.prisma.questionOption.findMany({ where: { questionId: parentId }, select: { id: true } })).map(
          (o) => o.id,
        ),
      );
      for (const [optionId, text] of Object.entries(fields.options as Record<string, string>)) {
        if (!valid.has(optionId) || !String(text).trim()) continue;
        const value = (fields.feedback as Record<string, unknown> | undefined)?.[optionId];
        const feedback = typeof value === 'string' ? value.trim().slice(0, 500) || null : null;
        await this.prisma.questionOptionTranslation.upsert({
          where: { optionId_languageCode: { optionId, languageCode: lang } },
          create: { optionId, languageCode: lang, feedback, text: String(text).trim() },
          update: { feedback, text: String(text).trim() },
        });
      }
    }

    // Editing the English text of live content takes it back to review.
    if (lang === BASE_LANGUAGE && def.hasPublishStatus && parent.status === 'PUBLISHED') {
      await this.delegate(def.parentModel).update({ where: { id: parentId }, data: { status: 'IN_REVIEW' } });
    }
    await this.audit.record(
      user.id,
      opts.machine ? 'translation.ai_draft' : 'translation.edit',
      entity,
      parentId,
      { lang },
    );
    return this.list(entity, parentId);
  }

  async submit(entity: string, parentId: string, lang: string, user: RequestUser) {
    const def = this.def(entity);
    const row = await this.delegate(def.model).findUnique({ where: this.where(def, parentId, lang) });
    if (!row) throw new NotFoundException('Nothing to submit — save the text first');
    await this.delegate(def.model).update({
      where: { id: row.id },
      data: { status: 'PENDING_REVIEW', reviewNote: null },
    });
    await this.audit.record(user.id, 'translation.submit', entity, parentId, { lang });
    return this.list(entity, parentId);
  }

  async verify(entity: string, parentId: string, lang: string, user: RequestUser, note?: string) {
    if (!VERIFY_ROLES.includes(user.role)) throw new ForbiddenException('Only reviewers can verify');
    const def = this.def(entity);
    const row = await this.delegate(def.model).findUnique({ where: this.where(def, parentId, lang) });
    if (!row) throw new NotFoundException();
    if (row.translatedById === user.id && user.role !== 'ADMIN') {
      throw new ForbiddenException('A different reviewer must verify your own text');
    }
    if (entity === 'question') {
      const opts = await this.prisma.questionOption.findMany({
        where: { questionId: parentId },
        include: { translations: { where: { languageCode: lang } } },
      });
      if (opts.some((o) => !o.translations.length)) {
        throw new BadRequestException('Every answer option needs text in this language before verifying');
      }
    }
    await this.delegate(def.model).update({
      where: { id: row.id },
      data: { status: 'VERIFIED', verifiedById: user.id, verifiedAt: new Date(), reviewNote: note ?? null },
    });
    await this.audit.record(user.id, 'translation.verify', entity, parentId, { lang, note });
    return this.list(entity, parentId);
  }

  async reject(entity: string, parentId: string, lang: string, user: RequestUser, note?: string) {
    if (!VERIFY_ROLES.includes(user.role)) throw new ForbiddenException('Only reviewers can reject');
    const def = this.def(entity);
    const row = await this.delegate(def.model).findUnique({ where: this.where(def, parentId, lang) });
    if (!row) throw new NotFoundException();
    await this.delegate(def.model).update({
      where: { id: row.id },
      data: { status: 'REJECTED', reviewNote: note ?? 'Needs changes', verifiedById: null, verifiedAt: null },
    });
    await this.audit.record(user.id, 'translation.reject', entity, parentId, { lang, note });
    return this.list(entity, parentId);
  }

  /** Machine-translated first draft from English. Always saved as DRAFT and flagged. */
  async aiDraft(entity: string, parentId: string, lang: string, user: RequestUser) {
    if (lang === BASE_LANGUAGE) throw new BadRequestException('Choose a target language');
    const def = this.def(entity);
    const language = await this.prisma.language.findUnique({ where: { code: lang } });
    if (!language) throw new BadRequestException('Unknown language');
    const base = await this.delegate(def.model).findUnique({ where: this.where(def, parentId, BASE_LANGUAGE) });
    if (!base) throw new BadRequestException('Write the English text first');

    const fields: Record<string, unknown> = Object.fromEntries(def.fields.map((f) => [f, base[f]]));
    if (entity === 'question') {
      const feedback: Record<string, Record<string, string>> = {};
      fields.options = (await this.questionOptionTexts(parentId, feedback))[BASE_LANGUAGE] ?? {};
      fields.feedback = feedback[BASE_LANGUAGE] ?? {};
    }

    const raw = await this.ai.complete({
      system:
        'You translate public-health nutrition and food-safety education for Zambia. Keep meaning exact, use simple everyday words, keep numbers, units, names of laws and Markdown formatting unchanged. Respond with JSON only.',
      prompt: `TASK: TRANSLATE\nTarget language: ${language.name} (${language.nativeName}).\nReturn {"fields": {...}} with the same keys; translate string values only.\nFIELDS:\n${JSON.stringify(fields)}`,
      maxTokens: 4000,
    });
    const out = extractJson<{ fields: Record<string, unknown> }>(raw).fields ?? {};
    return this.upsert(entity, parentId, lang, out, user, { machine: true });
  }

  /** Everything waiting for a reviewer, across all content types. */
  async reviewQueue() {
    const items: {
      entity: string;
      parentId: string;
      languageCode: string;
      title: string;
      machineTranslated: boolean;
      updatedAt: Date;
    }[] = [];
    for (const [entity, def] of Object.entries(REGISTRY)) {
      const rows = await this.delegate(def.model).findMany({
        where: { status: 'PENDING_REVIEW' },
        orderBy: { updatedAt: 'asc' },
        take: 200,
      });
      for (const r of rows) {
        items.push({
          entity,
          parentId: r[def.parentKey],
          languageCode: r.languageCode,
          title: String(r[def.titleField] ?? '').slice(0, 140),
          machineTranslated: r.machineTranslated,
          updatedAt: r.updatedAt,
        });
      }
    }
    const ui = await this.prisma.uiString.findMany({ where: { status: 'PENDING_REVIEW' }, take: 200 });
    for (const u of ui) {
      items.push({
        entity: 'ui',
        parentId: u.key,
        languageCode: u.languageCode,
        title: u.value.slice(0, 140),
        machineTranslated: u.machineTranslated,
        updatedAt: u.updatedAt,
      });
    }
    return items.sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
  }

  /** Language coverage summary for list screens: { en: 'VERIFIED', bem: 'DRAFT' } */
  static statusMap(rows: { languageCode: string; status: string }[]) {
    return Object.fromEntries(rows.map((r) => [r.languageCode, r.status]));
  }
}

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  DISCLAIMERS,
  type FoodScanItem,
  type FoodScanResultDto,
  type IngredientExplanation,
  type LabelScanResultDto,
  type NutritionPanel,
} from '@nutrialert/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { AiService, type AiImage } from './ai/ai.service.js';
import { FoodsService } from '../foods/foods.controller.js';
import { IngredientsService } from '../ingredients/ingredients.controller.js';
import { pick } from '../translations/pick.js';
import { toSourceRef } from '../content/content.service.js';
import { detectImage, extractJson, round } from '../common/util.js';
import { buildHighlights, kjToKcal, salToSodiumMg } from './nutrition-rules.js';
import { env } from '../config/env.js';

const num = z.preprocess((v) => (v === '' || v === undefined ? null : typeof v === 'string' ? Number(v.replace(',', '.')) : v), z.number().nullable().catch(null));
const str = z.string().nullable().catch(null);

const labelAiSchema = z.object({
  readable: z.boolean().catch(false),
  productName: str.optional().default(null),
  ingredients: z.array(z.string()).catch([]),
  allergenStatements: z.array(z.string()).catch([]),
  nutrition: z
    .object({
      per: str.optional().default(null),
      servingSize: str.optional().default(null),
      energyKcal: num.optional().default(null),
      energyKj: num.optional().default(null),
      proteinG: num.optional().default(null),
      carbsG: num.optional().default(null),
      sugarG: num.optional().default(null),
      fatG: num.optional().default(null),
      saturatedFatG: num.optional().default(null),
      sodiumMg: num.optional().default(null),
      saltG: num.optional().default(null),
      fibreG: num.optional().default(null),
    })
    .nullable()
    .catch(null),
  dateMarks: z.array(z.object({ type: z.string(), value: z.string() })).catch([]),
});

const explainAiSchema = z.object({
  items: z
    .array(
      z.object({
        raw: z.string(),
        name: z.string(),
        kind: z.string().nullable().catch(null),
        isAllergen: z.boolean().catch(false),
        purpose: z.string().catch(''),
        relevance: z.string().catch(''),
      }),
    )
    .catch([]),
});

const mealAiSchema = z.object({
  readable: z.boolean().catch(false),
  items: z
    .array(
      z.object({
        name: z.string(),
        confidence: z.number().min(0).max(1).catch(0.5),
        estimatedGrams: z.number().positive().max(3000).catch(100),
        alternatives: z.array(z.string()).catch([]),
      }),
    )
    .catch([]),
  notes: z.array(z.string()).catch([]),
});

const LABEL_SYSTEM = `You read packaged food labels for a consumer education app in Zambia.
Extract exactly what is printed. Never guess values that are not visible — use null.
Respond with a single JSON object only.`;

const LABEL_FORMAT = `Return JSON:
{"readable": boolean (false if the label text cannot be read reliably),
 "productName": string|null,
 "ingredients": string[] (each ingredient as printed, in order, keep E-numbers),
 "allergenStatements": string[] (e.g. "Contains: milk, soya", "May contain nuts"),
 "nutrition": {"per": "100g"|"100ml"|"serving"|null, "servingSize": string|null, "energyKcal": number|null, "energyKj": number|null,
   "proteinG": number|null, "carbsG": number|null, "sugarG": number|null, "fatG": number|null, "saturatedFatG": number|null,
   "sodiumMg": number|null, "saltG": number|null, "fibreG": number|null} | null,
 "dateMarks": [{"type": "Best before"|"Use by"|"Expiry"|"Manufactured"|string, "value": string}]}`;

@Injectable()
export class ScansService {
  private readonly log = new Logger('Scans');

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly storage: StorageService,
    private readonly foods: FoodsService,
    private readonly ingredients: IngredientsService,
  ) {}

  validateImage(file?: Express.Multer.File): AiImage {
    if (!file) throw new BadRequestException('Please attach a photo');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      throw new BadRequestException('Photo must be JPEG, PNG or WebP');
    }
    if (file.size > env.SCAN_MAX_BYTES) throw new BadRequestException('Photo is too large');
    // Trust the bytes, not the declared type.
    const actual = detectImage(file.buffer);
    if (!actual) throw new BadRequestException('Photo must be JPEG, PNG or WebP');
    return { data: file.buffer, mimeType: actual };
  }

  /* ───────────── Label scanner ───────────── */

  async scanLabel(input: { image?: AiImage; text?: string }, lang: string, userId?: string): Promise<LabelScanResultDto> {
    const raw = await this.ai.complete({
      system: LABEL_SYSTEM,
      prompt: input.text
        ? `TASK: READ_LABEL\nThe user typed the label text below.\n${LABEL_FORMAT}\nLABEL TEXT:\n${input.text}`
        : `TASK: READ_LABEL\nRead the food label in this photo.\n${LABEL_FORMAT}`,
      image: input.image,
      maxTokens: 1500,
    });
    let parsed: z.infer<typeof labelAiSchema>;
    try {
      parsed = labelAiSchema.parse(extractJson(raw));
    } catch (e) {
      this.log.warn(`Unparseable label response: ${(e as Error).message}`);
      return this.unclearLabel();
    }
    if (!parsed.readable || (!parsed.ingredients.length && !parsed.nutrition)) return this.unclearLabel();

    const nutrition = normaliseNutrition(parsed.nutrition);
    const explanations = await this.explainIngredients(parsed.ingredients.slice(0, 60), lang);
    const allergens = mergeAllergens(
      explanations.filter((i) => i.isAllergen).map((i) => i.name),
      parsed.allergenStatements,
    );
    const result: LabelScanResultDto = {
      status: 'OK',
      scanId: null,
      productName: parsed.productName,
      ingredients: explanations,
      allergens,
      nutrition,
      dateMarks: parsed.dateMarks,
      highlights: buildHighlights(nutrition, explanations, allergens),
      disclaimer: DISCLAIMERS.labelScan,
    };
    result.scanId = await this.saveScan('LABEL', result, userId, input.image);
    return result;
  }

  private unclearLabel(): LabelScanResultDto {
    return {
      status: 'UNCLEAR',
      message: "We couldn't read this label clearly. Retake the photo in good light, close up and flat, or type the text.",
      scanId: null,
      productName: null,
      ingredients: [],
      allergens: [],
      nutrition: null,
      dateMarks: [],
      highlights: [],
      disclaimer: DISCLAIMERS.labelScan,
    };
  }

  /** Curated (reviewed) explanations first; AI fills the gaps, clearly flagged as not reviewed. */
  private async explainIngredients(raws: string[], lang: string): Promise<IngredientExplanation[]> {
    const matches = await this.ingredients.match(raws, lang);
    const out: IngredientExplanation[] = matches.map(({ raw, ingredient }) => {
      const p = ingredient ? pick(ingredient.translations, lang) : null;
      const reviewed = !!p && p.t.status === 'VERIFIED';
      return {
        raw,
        matched: !!ingredient && reviewed,
        name: p?.t.name ?? cleanName(raw),
        kind: ingredient?.kind ?? null,
        eNumber: ingredient?.eNumber ?? null,
        isAllergen: ingredient?.isAllergen ?? false,
        flags: ingredient?.flags ?? [],
        purpose: reviewed ? p!.t.purpose : null,
        relevance: reviewed ? p!.t.relevance : null,
        reviewed,
        source: ingredient?.source ? toSourceRef(ingredient.source) : null,
      };
    });

    const missing = out.filter((i) => !i.reviewed);
    if (missing.length) {
      await this.ingredients.recordUnknown(matches.filter((m) => !m.ingredient).map((m) => m.key));
      try {
        const raw = await this.ai.complete({
          system:
            'You explain food ingredients to Zambian consumers in plain, neutral language (one short sentence each). Do not claim an ingredient causes or cures disease. Do not give medical advice. Respond with JSON only.',
          prompt: `TASK: EXPLAIN_INGREDIENTS\nFor each ingredient return {"raw","name","kind" (ADDITIVE|SWEETENER|PRESERVATIVE|COLOUR|ALLERGEN|NUTRIENT|BASE|OTHER),"isAllergen","purpose" (what it is commonly used for),"relevance" (nutritional/health relevance)}.\nReturn {"items": [...]}.\nINGREDIENTS:\n${missing.map((m) => `- ${m.raw}`).join('\n')}`,
          maxTokens: 2500,
        });
        const ai = explainAiSchema.parse(extractJson(raw)).items;
        for (const m of missing) {
          const hit = ai.find((a) => a.raw.trim().toLowerCase() === m.raw.trim().toLowerCase()) ?? ai.find((a) => a.name.toLowerCase() === m.name.toLowerCase());
          if (!hit) continue;
          m.purpose = hit.purpose || null;
          m.relevance = hit.relevance || null;
          m.kind = m.kind ?? hit.kind;
          m.isAllergen = m.isAllergen || hit.isAllergen;
        }
      } catch (e) {
        this.log.warn(`Ingredient explanation fallback failed: ${(e as Error).message}`);
      }
    }
    return out;
  }

  /* ───────────── Meal photo → estimated kcal ───────────── */

  async scanFood(image: AiImage, lang: string, userId?: string): Promise<FoodScanResultDto> {
    const known = await this.foods.knownNames();
    const raw = await this.ai.complete({
      system:
        'You identify foods on a plate for an education app in Zambia (nshima, relishes, kapenta, beans, vegetables, meat, fish, etc). Estimate visible portion weights in grams. Be honest about uncertainty. Respond with JSON only.',
      prompt: `TASK: IDENTIFY_MEAL
Return {"readable": boolean (false if no food is clearly visible), "items": [{"name": string, "confidence": 0..1, "estimatedGrams": number, "alternatives": string[]}], "notes": string[]}.
Prefer these names when they fit (they exist in our food table):
${known.join('; ')}`,
      image,
      maxTokens: 1200,
    });
    let parsed: z.infer<typeof mealAiSchema>;
    try {
      parsed = mealAiSchema.parse(extractJson(raw));
    } catch {
      return this.unclearFood();
    }
    if (!parsed.readable || !parsed.items.length) return this.unclearFood();

    const items: FoodScanItem[] = [];
    for (const it of parsed.items.slice(0, 10)) {
      const { match, alternatives } = await this.foods.matchByName(it.name, lang);
      const altFromAi = [];
      for (const a of it.alternatives.slice(0, 2)) {
        const m = (await this.foods.matchByName(a, lang)).match;
        if (m && m.id !== match?.id) altFromAi.push(m);
      }
      const alts = [...altFromAi, ...alternatives].filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i && a.id !== match?.id);
      items.push(this.computeItem(it.name, it.confidence, it.estimatedGrams, match ? this.foods.toMatch(match, lang) : null, alts.slice(0, 4).map((a) => this.foods.toMatch(a, lang)), match));
    }
    const result = this.summarise(items, parsed.notes);
    result.scanId = await this.saveScan('FOOD', result, userId, image);
    return result;
  }

  /** User adjusted portions / picked different foods — pure calculation from the food table. */
  async recalculate(rows: { foodId: string; grams: number }[], lang: string): Promise<FoodScanResultDto> {
    const foods = await this.prisma.food.findMany({
      where: { id: { in: rows.map((r) => r.foodId) } },
      include: { names: { where: { languageCode: { in: [lang, 'en'] } } } },
    });
    const byId = new Map(foods.map((f) => [f.id, f]));
    const items = rows.flatMap((r) => {
      const f = byId.get(r.foodId);
      if (!f) return [];
      const m = this.foods.toMatch(f, lang);
      return [this.computeItem(m.name, 1, r.grams, m, [], f)];
    });
    return this.summarise(items, []);
  }

  private computeItem(
    detectedName: string,
    confidence: number,
    grams: number,
    match: ReturnType<FoodsService['toMatch']> | null,
    alternatives: ReturnType<FoodsService['toMatch']>[],
    food: { kcalPer100g: number; proteinG: number | null; carbsG: number | null; fatG: number | null } | null,
  ): FoodScanItem {
    const g = round(grams);
    const f = (v: number | null | undefined) => (v == null || !food ? null : round((v * g) / 100, 1));
    return {
      detectedName,
      confidence: round(confidence, 2),
      grams: g,
      match,
      alternatives,
      kcal: food ? round((food.kcalPer100g * g) / 100) : null,
      proteinG: f(food?.proteinG),
      carbsG: f(food?.carbsG),
      fatG: f(food?.fatG),
    };
  }

  private summarise(items: FoodScanItem[], notes: string[]): FoodScanResultDto {
    const total = items.reduce((s, i) => s + (i.kcal ?? 0), 0);
    const lowConfidence = items.some((i) => i.confidence < 0.6);
    const spread = lowConfidence ? 0.35 : 0.25;
    const extraNotes = [
      ...notes,
      ...(items.some((i) => !i.match) ? ['Some foods are not in our food table yet, so they are not counted. Choose a similar food to include them.'] : []),
      'Cooking oil, sugar and sauces are often not visible and can add a lot of energy.',
    ];
    return {
      status: 'OK',
      scanId: null,
      items,
      totalKcal: round(total),
      rangeKcal: { low: round(total * (1 - spread), -1), high: round(total * (1 + spread), -1) },
      notes: extraNotes,
      disclaimer: DISCLAIMERS.foodEstimate,
    };
  }

  private unclearFood(): FoodScanResultDto {
    return {
      status: 'UNCLEAR',
      message: "We couldn't recognise food in this photo. Take it from above, in good light, with the whole plate visible.",
      scanId: null,
      items: [],
      totalKcal: 0,
      rangeKcal: { low: 0, high: 0 },
      notes: [],
      disclaimer: DISCLAIMERS.foodEstimate,
    };
  }

  /* ───────────── Persistence (privacy-first) ───────────── */

  private async saveScan(type: 'LABEL' | 'FOOD', result: unknown, userId?: string, image?: AiImage): Promise<string> {
    let imageKey: string | null = null;
    if (userId && image && this.storage.configured) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { consentStorePhotos: true } });
      if (user?.consentStorePhotos) {
        const ext = image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/webp' ? 'webp' : 'jpg';
        imageKey = await this.storage.put(`scans/${userId}/${Date.now()}.${ext}`, image.data, image.mimeType);
      }
    }
    const scan = await this.prisma.scan.create({
      data: { type, userId, imageKey, provider: `${this.ai.provider}:${this.ai.modelName}`, result: result as object },
    });
    return scan.id;
  }

  async history(userId: string) {
    const scans = await this.prisma.scan.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
    return Promise.all(
      scans.map(async (s) => ({
        id: s.id,
        type: s.type,
        createdAt: s.createdAt,
        result: s.result,
        imageUrl: s.imageKey ? await this.storage.signedUrl(s.imageKey) : null,
      })),
    );
  }
}

function normaliseNutrition(n: z.infer<typeof labelAiSchema>['nutrition']): NutritionPanel | null {
  if (!n) return null;
  const panel: NutritionPanel = {
    per: n.per,
    servingSize: n.servingSize,
    energyKcal: n.energyKcal ?? (n.energyKj != null ? kjToKcal(n.energyKj) : null),
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    sugarG: n.sugarG,
    fatG: n.fatG,
    saturatedFatG: n.saturatedFatG,
    sodiumMg: n.sodiumMg ?? (n.saltG != null ? salToSodiumMg(n.saltG) : null),
    fibreG: n.fibreG,
  };
  const hasAny = Object.entries(panel).some(([k, v]) => k !== 'per' && k !== 'servingSize' && v != null);
  return hasAny ? panel : null;
}

const cleanName = (raw: string) => raw.replace(/\(\s*\d+[.,]?\d*\s*%\s*\)/g, '').replace(/\s+/g, ' ').trim();

/** "Contains: milk, soya" + matched allergen ingredients → one de-duplicated list. */
function mergeAllergens(fromIngredients: string[], statements: string[]): string[] {
  const out = new Map<string, string>();
  const add = (v: string) => {
    const clean = v.replace(/^\s*(contains|allergens?)\s*[:\-]\s*/i, '').trim();
    if (!clean) return;
    const key = clean.toLowerCase().replace(/\s+flour$/, '');
    if (![...out.keys()].some((k) => k.includes(key) || key.includes(k))) out.set(key, clean);
  };
  fromIngredients.forEach(add);
  for (const s of statements) {
    if (/may contain/i.test(s)) out.set(s.toLowerCase(), s.trim());
    else s.split(/,|\band\b/).forEach(add);
  }
  return [...out.values()];
}

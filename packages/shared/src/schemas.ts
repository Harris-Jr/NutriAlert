import { z } from 'zod';
import {
  ALERT_KINDS,
  ALERT_SEVERITIES,
  CONTENT_STATUSES,
  FACT_KINDS,
  FACT_VERDICTS,
  FACT_AUDIENCES,
  CLINICAL_PROFESSIONS,
  CLINICAL_REGULATORS,
  CLINICAL_CHECK_METHODS,
  DIFFICULTIES,
  INGREDIENT_KINDS,
  QUESTION_TYPES,
  QUIZ_MODES,
  ROLES,
  SOURCE_TYPES,
} from './constants.js';

/* ---------- Auth ---------- */

export const zambianPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .transform((v) => (v.startsWith('0') ? `+260${v.slice(1)}` : v.startsWith('260') ? `+${v}` : v))
  .refine((v) => /^\+\d{9,15}$/.test(v), 'Enter a valid phone number, e.g. 0971234567');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128);

export const registerEmailSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().transform((v) => v.toLowerCase()),
  password: passwordSchema,
  preferredLanguage: z.string().default('en'),
});

export const loginEmailSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});

export const verifyEmailSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  code: z.string().regex(/^\d{6}$/),
});

export const requestPhoneOtpSchema = z.object({ phone: zambianPhone });

export const verifyPhoneOtpSchema = z.object({
  phone: zambianPhone,
  code: z.string().regex(/^\d{6}$/),
  name: z.string().trim().max(80).optional(),
  preferredLanguage: z.string().optional(),
});

export const forgotPasswordSchema = z.object({ email: z.email().transform((v) => v.toLowerCase()) });

export const resetPasswordSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  code: z.string().regex(/^\d{6}$/),
  password: passwordSchema,
});

export const refreshSchema = z.object({ refreshToken: z.string().min(10) });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  preferredLanguage: z.string().optional(),
  consentStorePhotos: z.boolean().optional(),
  alertsOptIn: z.boolean().optional(),
});

/* ---------- Content ---------- */

export const sourceSchema = z.object({
  title: z.string().trim().min(2),
  type: z.enum(SOURCE_TYPES),
  publisher: z.string().trim().optional().nullable(),
  year: z.number().int().min(1900).max(2100).optional().nullable(),
  url: z.url().optional().nullable().or(z.literal('')),
  citation: z.string().optional().nullable(),
});

export const categorySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  icon: z.string().optional().nullable(),
  order: z.number().int().default(0),
});

export const articleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes'),
  categoryId: z.string(),
  coverImageUrl: z.string().optional().nullable(),
  readMinutes: z.number().int().min(1).max(60).default(3),
  sources: z
    .array(z.object({ sourceId: z.string(), section: z.string().optional().nullable() }))
    .default([]),
});

export const questionSchema = z.object({
  categoryId: z.string(),
  type: z.enum(QUESTION_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  sourceId: z.string().optional().nullable(),
  sourceSection: z.string().optional().nullable(),
  options: z
    .array(z.object({ id: z.string().optional(), isCorrect: z.boolean() }))
    .min(2)
    .max(6)
    .refine((o) => o.filter((x) => x.isCorrect).length === 1, 'Exactly one option must be correct'),
});

/** Bulk import row (English base text) — used for the ~400 question bank. */
export const questionImportRowSchema = z.object({
  category: z.string().min(1), // category slug
  type: z.enum(QUESTION_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  prompt: z.string().min(3),
  explanation: z.string().min(3),
  options: z.array(z.string().min(1)).min(2).max(6),
  correctIndex: z.number().int().min(0),
  source: z.string().optional(), // source title
  sourceSection: z.string().optional(),
});

export const alertSchema = z.object({
  kind: z.enum(ALERT_KINDS),
  severity: z.enum(ALERT_SEVERITIES),
  sourceId: z.string().optional().nullable(),
  sourceName: z.string().trim().min(2),
  sourceUrl: z.string().optional().nullable(),
  issuedAt: z.coerce.date(),
  expiresAt: z.coerce.date().optional().nullable(),
  productName: z.string().optional().nullable(),
  batchInfo: z.string().optional().nullable(),
  region: z.string().optional().nullable(),
});

export const alertFeedSchema = z.object({
  name: z.string().min(2),
  url: z.url(),
  enabled: z.boolean().default(true),
});

export const foodSchema = z.object({
  code: z.string().optional().nullable(),
  sourceId: z.string().optional().nullable(),
  group: z.string().optional().nullable(),
  kcalPer100g: z.number().min(0).max(1000),
  proteinG: z.number().min(0).optional().nullable(),
  carbsG: z.number().min(0).optional().nullable(),
  fatG: z.number().min(0).optional().nullable(),
  fibreG: z.number().min(0).optional().nullable(),
  sugarG: z.number().min(0).optional().nullable(),
  sodiumMg: z.number().min(0).optional().nullable(),
  defaultPortionG: z.number().min(1).max(2000),
  portionUnits: z
    .array(z.object({ label: z.string(), grams: z.number().positive() }))
    .default([]),
});

export const foodImportRowSchema = foodSchema.extend({
  name: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  source: z.string().optional(),
});

export const ingredientSchema = z.object({
  key: z.string().trim().toLowerCase().min(1),
  eNumber: z.string().optional().nullable(),
  kind: z.enum(INGREDIENT_KINDS),
  isAllergen: z.boolean().default(false),
  flags: z.array(z.string()).default([]),
  synonyms: z.array(z.string()).default([]),
  sourceId: z.string().optional().nullable(),
});

export const roleUpdateSchema = z.object({ role: z.enum(ROLES) });

/** Generic translation payload: fields depend on the entity. */
export const translationUpsertSchema = z.object({
  fields: z.record(z.string(), z.any()),
});

export const reviewDecisionSchema = z.object({
  note: z.string().max(1000).optional(),
});

/* ---------- Quiz ---------- */

export const startQuizSchema = z.object({
  categoryId: z.string().optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  mode: z.enum(QUIZ_MODES).default('PRACTICE'),
  count: z.coerce.number().int().min(3).max(30).default(10),
  lang: z.string().default('en'),
});

export const answerSchema = z.object({
  questionId: z.string(),
  optionId: z.string().nullable(), // null = timed out
});

/* ---------- Scans ---------- */

export const labelTextSchema = z.object({
  text: z.string().min(3).max(8000),
  lang: z.string().default('en'),
});

export const recalcSchema = z.object({
  items: z
    .array(z.object({ foodId: z.string(), grams: z.number().positive().max(3000) }))
    .min(1)
    .max(20),
  lang: z.string().default('en'),
});

export const pushTokenSchema = z.object({
  kind: z.enum(['EXPO', 'WEBPUSH']),
  token: z.string().min(10),
  platform: z.enum(['ios', 'android', 'web']),
  subscription: z.any().optional(),
});

export const factSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes'),
  kind: z.enum(FACT_KINDS),
  verdict: z.enum(FACT_VERDICTS).optional().nullable(),
  context: z.string().trim().max(80).optional().nullable(),
  topic: z.string().trim().max(80).optional().nullable(),
  audience: z.enum(FACT_AUDIENCES).optional().nullable(),
  refCode: z.string().trim().max(40).optional().nullable(),
  reviewNote: z.string().optional().nullable(),
  sources: z
    .array(z.object({ sourceId: z.string(), section: z.string().optional().nullable() }))
    .default([]),
});

export const clinicalApplicationSchema = z.object({
  registeredName: z.string().trim().min(3).max(120),
  profession: z.enum(CLINICAL_PROFESSIONS),
  regulator: z.enum(CLINICAL_REGULATORS),
  registrationNumber: z.string().trim().min(3).max(40),
  facility: z.string().trim().min(3).max(160),
  district: z.string().trim().max(80).optional().nullable(),
  licenceExpiresOn: z.iso.date().optional().nullable(),
  /** The applicant agrees to their registration being checked with the council. */
  consent: z.literal(true),
});

export const clinicalDecisionSchema = z.object({
  method: z.enum(CLINICAL_CHECK_METHODS),
  validUntil: z.iso.date(),
  note: z.string().trim().max(500).optional().nullable(),
});
export const clinicalReasonSchema = z.object({ reason: z.string().trim().min(5).max(500) });

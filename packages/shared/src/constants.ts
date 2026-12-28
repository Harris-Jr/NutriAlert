/** Languages supported in Phase 1. English is the base language: every
 * piece of content is written and verified in English first; other
 * languages are only shown to users once a verified reviewer confirms them. */
export const BASE_LANGUAGE = 'en' as const;

/**
 * Switches for whole features, shared by the app and the API.
 * phoneSignIn: sign-in with an SMS code. Off until an SMS provider (Africa's
 * Talking or Twilio) is set up and approved. To turn it on: set it to true,
 * set SMS_PROVIDER and its keys in the API's .env, then rebuild the app and API.
 * The phone code is kept intact while it is off.
 */
export const FEATURES = {
  phoneSignIn: false,
} as const;

export const DEFAULT_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'bem', name: 'Bemba', nativeName: 'Ichibemba' },
  { code: 'nya', name: 'Nyanja', nativeName: 'Chinyanja' },
  { code: 'toi', name: 'Tonga', nativeName: 'Chitonga' },
] as const;

export type LanguageCode = string;

export const ROLES = ['USER', 'EDITOR', 'TRANSLATOR', 'REVIEWER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Roles allowed into the admin panel. */
export const STAFF_ROLES: Role[] = ['EDITOR', 'TRANSLATOR', 'REVIEWER', 'ADMIN'];
/** Roles allowed to verify content / translations. */
export const VERIFIER_ROLES: Role[] = ['REVIEWER', 'ADMIN'];

export const TRANSLATION_STATUSES = ['DRAFT', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'] as const;
export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];

export const CONTENT_STATUSES = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const QUESTION_TYPES = ['MULTIPLE_CHOICE', 'TRUE_FALSE'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUIZ_MODES = ['PRACTICE', 'TIMED', 'TRUE_FALSE'] as const;
export type QuizMode = (typeof QUIZ_MODES)[number];

export const ALERT_KINDS = ['OFFICIAL', 'EDUCATIONAL'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const ALERT_SEVERITIES = ['INFO', 'WARNING', 'CRITICAL'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export const SOURCE_TYPES = [
  'LEGISLATION',
  'STANDARD',
  'GUIDELINE',
  'GOVERNMENT_NOTICE',
  'FOOD_COMPOSITION_TABLE',
  'REFERENCE',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const INGREDIENT_KINDS = [
  'ADDITIVE',
  'SWEETENER',
  'PRESERVATIVE',
  'COLOUR',
  'ALLERGEN',
  'NUTRIENT',
  'BASE',
  'OTHER',
] as const;
export type IngredientKind = (typeof INGREDIENT_KINDS)[number];

/** Entities whose text can be translated and verified in the admin panel. */
export const TRANSLATABLE_ENTITIES = [
  'article',
  'category',
  'question',
  'alert',
  'ingredient',
  'food',
  'fact',
] as const;
export type TranslatableEntity = (typeof TRANSLATABLE_ENTITIES)[number];

/** Seconds per question in timed challenges. */
export const TIMED_SECONDS_PER_QUESTION = 20;

/** "Did you know?" facts and "Myth Buster" cards. */
export const FACT_KINDS = ['DID_YOU_KNOW', 'MYTH_BUSTER'] as const;
export type FactKind = (typeof FACT_KINDS)[number];
export const FACT_VERDICTS = ['FALSE', 'NEEDS_CONTEXT', 'TRUE', 'FOOD_SAFETY', 'INSUFFICIENT_EVIDENCE', 'CULTURAL_PRACTICE'] as const;
export type FactVerdict = (typeof FACT_VERDICTS)[number];
export const FACT_AUDIENCES = ['PREGNANCY', 'CHILDREN'] as const;

/** Health worker (clinical) verification. */
export const CLINICAL_PROFESSIONS = ['MEDICAL_DOCTOR', 'CLINICAL_OFFICER', 'NURSE', 'MIDWIFE', 'NUTRITIONIST', 'DIETITIAN', 'OTHER_HEALTH'] as const;
export type ClinicalProfession = (typeof CLINICAL_PROFESSIONS)[number];
/** HPCZ: Health Professions Council of Zambia. NMCZ: Nursing and Midwifery Council of Zambia. */
export const CLINICAL_REGULATORS = ['HPCZ', 'NMCZ', 'OTHER'] as const;
export type ClinicalRegulator = (typeof CLINICAL_REGULATORS)[number];
export const CLINICAL_CHECK_METHODS = ['REGISTER', 'COUNCIL_CONTACT', 'CERTIFICATE_SEEN'] as const;
export type ClinicalCheckMethod = (typeof CLINICAL_CHECK_METHODS)[number];
/** Longest an approval can last. Practising certificates are renewed yearly. */
export const CLINICAL_MAX_MONTHS = 13;

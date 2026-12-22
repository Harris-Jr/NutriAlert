import type {
  AlertKind,
  AlertSeverity,
  Difficulty,
  QuestionType,
  Role,
  SourceType,
  TranslationStatus,
} from './constants.js';

/** Every localized response says which language was actually served, so
 * the app can show "Showing English — Bemba translation not yet verified". */
export interface Localized {
  lang: string;
  fallback: boolean;
}

export interface AuthUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: Role;
  preferredLanguage: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  consentStorePhotos: boolean;
  alertsOptIn: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface SourceRef {
  id: string;
  title: string;
  type: SourceType;
  publisher: string | null;
  year: number | null;
  url: string | null;
  section?: string | null;
}

export interface CategoryDto extends Localized {
  id: string;
  slug: string;
  icon: string | null;
  name: string;
  description: string | null;
  articleCount: number;
  questionCount: number;
}

export interface ArticleSummaryDto extends Localized {
  id: string;
  slug: string;
  categoryId: string;
  coverImageUrl: string | null;
  readMinutes: number;
  title: string;
  summary: string;
  publishedAt: string | null;
  read?: boolean;
}

export interface ArticleDto extends ArticleSummaryDto {
  body: string;
  sources: SourceRef[];
  verifiedAt: string | null;
}

export interface QuizQuestionDto extends Localized {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  options: { id: string; text: string }[];
}

export interface QuizStartDto {
  attemptId: string;
  mode: string;
  secondsPerQuestion: number | null;
  questions: QuizQuestionDto[];
}

export interface AnswerResultDto {
  feedback?: string | null;
  correct: boolean;
  correctOptionId: string;
  explanation: string;
  source: SourceRef | null;
}

export interface QuizResultDto {
  attemptId: string;
  score: number;
  total: number;
  percent: number;
  review: { questionId: string; prompt: string; correct: boolean; explanation: string }[];
}

export interface ProgressDto {
  totals: { attempts: number; questionsAnswered: number; correct: number; percent: number };
  articlesRead: number;
  byCategory: {
    categoryId: string;
    name: string;
    answered: number;
    correct: number;
    percent: number;
    needsRevision: boolean;
  }[];
  recentAttempts: { id: string; score: number; total: number; completedAt: string; mode: string }[];
}

export interface AlertDto extends Localized {
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  body: string;
  sourceName: string;
  sourceUrl: string | null;
  issuedAt: string;
  expiresAt: string | null;
  productName: string | null;
  batchInfo: string | null;
  region: string | null;
  verifiedOfficial: boolean;
}

export interface IngredientExplanation {
  raw: string;
  matched: boolean;
  name: string;
  kind: string | null;
  eNumber: string | null;
  isAllergen: boolean;
  flags: string[];
  purpose: string | null;
  relevance: string | null;
  reviewed: boolean;
  source: SourceRef | null;
}

export interface NutritionPanel {
  per: string | null; // e.g. "100g", "serving"
  servingSize: string | null;
  energyKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  sugarG: number | null;
  fatG: number | null;
  saturatedFatG: number | null;
  sodiumMg: number | null;
  fibreG: number | null;
}

export interface Highlight {
  key: 'added_sugar' | 'sodium' | 'saturated_fat' | 'allergen' | 'additive';
  level: 'info' | 'notice';
  message: string;
}

export interface LabelScanResultDto {
  demo?: boolean;
  status: 'OK' | 'UNCLEAR';
  message?: string;
  scanId: string | null;
  productName: string | null;
  ingredients: IngredientExplanation[];
  allergens: string[];
  nutrition: NutritionPanel | null;
  dateMarks: { type: string; value: string }[];
  highlights: Highlight[];
  disclaimer: string;
}

export interface FoodMatch {
  foodId: string;
  name: string;
  kcalPer100g: number;
  defaultPortionG: number;
  portionUnits: { label: string; grams: number }[];
}

export interface FoodScanItem {
  detectedName: string;
  confidence: number; // 0..1
  grams: number;
  match: FoodMatch | null;
  alternatives: FoodMatch[];
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}

export interface FoodScanResultDto {
  demo?: boolean;
  status: 'OK' | 'UNCLEAR';
  message?: string;
  scanId: string | null;
  items: FoodScanItem[];
  totalKcal: number;
  rangeKcal: { low: number; high: number };
  notes: string[];
  disclaimer: string;
}

export interface TranslationRow {
  languageCode: string;
  status: TranslationStatus;
  fields: Record<string, unknown>;
  translatedById: string | null;
  verifiedById: string | null;
  verifiedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FactDto extends Localized {
  id: string;
  slug: string;
  kind: 'DID_YOU_KNOW' | 'MYTH_BUSTER';
  verdict: 'FALSE' | 'NEEDS_CONTEXT' | 'TRUE' | 'FOOD_SAFETY' | 'INSUFFICIENT_EVIDENCE' | 'CULTURAL_PRACTICE' | null;
  context: string | null;
  topic: string | null;
  audience: string | null;
  title: string;
  body: string;
  detail: string | null;
  sources: SourceRef[];
  verifiedAt: string | null;
}

export interface ClinicalStatusDto {
  /** True while a VERIFIED approval is in date. */
  access: boolean;
  status: 'NONE' | 'PENDING' | 'VERIFIED' | 'EXPIRED' | 'REJECTED' | 'REVOKED' | 'WITHDRAWN';
  validUntil: string | null;
  profession: string | null;
  regulator: string | null;
  /** Shown to the applicant when a request is rejected or access is revoked. */
  reason: string | null;
  submittedAt: string | null;
}

import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGINS: z.string().default('*'),
  /**
   * How many reverse proxies sit in front of the API. 0 (default) means the
   * API is reached directly and X-Forwarded-For is ignored, so clients can't
   * fake their address to dodge rate limits. Behind Render, Cloudflare or a
   * load balancer set 1 (one hop).
   */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  APP_NAME: z.string().default('NutriAlert Zambia'),
  APP_URL: z.string().default('http://localhost:8081'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(30),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: bool,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('NutriAlert Zambia <no-reply@nutrialert.local>'),

  SMS_PROVIDER: z.enum(['console', 'africastalking', 'twilio']).default('console'),
  AT_USERNAME: z.string().optional().default(''),
  AT_API_KEY: z.string().optional().default(''),
  AT_SENDER_ID: z.string().optional().default(''),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM: z.string().optional().default(''),

  AI_PROVIDER: z.enum(['mock', 'anthropic', 'openai', 'ollama']).default('ollama'),
  ADMIN_QUIZ_PROVIDER: z.enum(['ollama', 'gemini']).default('ollama'),
  GEMINI_ADULT_STAFF_ONLY: bool,
  GEMINI_STAFF_IDS: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  GEMINI_API_KEY: z.string().trim().default(''),
  GEMINI_MODEL: z
    .string()
    .regex(/^gemini-[a-z0-9.-]+$/)
    .default('gemini-3.1-flash-lite'),
  OLLAMA_MODEL: z
    .enum(['qwen3-vl:4b-instruct', 'qwen3-vl:4b', 'qwen3-vl:2b', 'qwen3-vl:8b'])
    .default('qwen3-vl:4b-instruct'),
  ANTHROPIC_API_KEY: z.string().optional().default(''),
  ANTHROPIC_MODEL: z.string().default('claude-haiku-5-5'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().optional().default(''),
  SCAN_MAX_BYTES: z.coerce.number().default(4_000_000),

  S3_ENDPOINT: z.string().optional().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('nutrialert'),
  S3_ACCESS_KEY: z.string().optional().default(''),
  S3_SECRET_KEY: z.string().optional().default(''),
  S3_FORCE_PATH_STYLE: bool,
  S3_PUBLIC_URL: z.string().optional().default(''),

  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@nutrialert.local'),
  EXPO_ACCESS_TOKEN: z.string().optional().default(''),

  ALERT_FEED_CRON: z.string().default('0 */6 * * *'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error(
    'Invalid environment configuration:\n' +
      parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`).join('\n'),
  );
  process.exit(1);
}

export const env = parsed.data;

if (env.AI_PROVIDER === 'anthropic' && !env.ANTHROPIC_API_KEY) {
  throw new Error('AI_PROVIDER=anthropic requires ANTHROPIC_API_KEY');
}
if (env.AI_PROVIDER === 'openai' && (!env.OPENAI_API_KEY || !env.OPENAI_MODEL)) {
  throw new Error('AI_PROVIDER=openai requires OPENAI_API_KEY and OPENAI_MODEL');
}

if (
  env.ADMIN_QUIZ_PROVIDER === 'gemini' &&
  (!env.GEMINI_STAFF_IDS.length || !env.GEMINI_ADULT_STAFF_ONLY || !env.GEMINI_API_KEY)
) {
  throw new Error(
    'Gemini requires an isolated adult staff deployment with GEMINI_ADULT_STAFF_ONLY=true and GEMINI_STAFF_IDS and a server key.',
  );
}
export const isProd = env.NODE_ENV === 'production';
if (isProd) {
  if (env.JWT_ACCESS_SECRET.length < 32 || env.JWT_ACCESS_SECRET.startsWith('change-me')) {
    throw new Error('Configure a random JWT_ACCESS_SECRET before deploying.');
  }
  const origins = env.CORS_ORIGINS.split(',').map((s) => s.trim());
  if (origins.some((s) => !s || s.includes('*'))) throw new Error('Set explicit production CORS_ORIGINS.');
}

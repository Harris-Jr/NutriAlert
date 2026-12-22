import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * DATABASE_URL  – runtime connection (Supabase: the pooled "transaction" URL, port 6543)
 * DIRECT_URL    – used for migrations (Supabase: the direct/session URL, port 5432)
 * For a plain self-hosted Postgres both can be the same URL.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node --import tsx prisma/seed.ts',
  },
  datasource: {
    // Falls back to a placeholder so `prisma generate` works without a database.
    url:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      'postgresql://user:pass@localhost:5432/nutrialert',
  },
});

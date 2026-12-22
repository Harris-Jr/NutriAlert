import { BASE_LANGUAGE } from '@nutrialert/shared';

interface Row {
  languageCode: string;
  status: string;
}

/**
 * Chooses which translation a user sees.
 * Non-English text is only shown once VERIFIED; otherwise the English base
 * text is served with `fallback: true` so the app can say so.
 */
export function pick<T extends Row>(
  rows: T[] | undefined,
  lang: string,
): { t: T; lang: string; fallback: boolean } | null {
  if (!rows?.length) return null;
  if (lang !== BASE_LANGUAGE) {
    const verified = rows.find((r) => r.languageCode === lang && r.status === 'VERIFIED');
    if (verified) return { t: verified, lang, fallback: false };
  }
  const base = rows.find((r) => r.languageCode === BASE_LANGUAGE);
  if (!base) return null;
  return { t: base, lang: BASE_LANGUAGE, fallback: lang !== BASE_LANGUAGE };
}

/** Prisma include filter: only load the requested language and English. */
export const langFilter = (lang: string) => ({
  where: { languageCode: { in: Array.from(new Set([lang, BASE_LANGUAGE])) } },
});

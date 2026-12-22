import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LANGUAGES, UI_STRINGS_EN, type UiKey } from '@nutrialert/shared';
import { api, setApiLanguage } from './api';

const LANG_KEY = 'na.lang';
const stringsKey = (lang: string) => `na.ui.${lang}`;

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

interface I18nValue {
  lang: string;
  languages: LanguageOption[];
  setLang: (code: string) => Promise<void>;
  t: (key: UiKey, vars?: Record<string, string | number>) => string;
  languageName: (code: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Interface text: bundled English is always available offline. Verified
 * translations are fetched from the API (managed in the admin panel) and cached.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState('en');
  const [strings, setStrings] = useState<Record<string, string>>({});
  const [languages, setLanguages] = useState<LanguageOption[]>([...DEFAULT_LANGUAGES]);

  const loadStrings = useCallback(async (code: string) => {
    if (code === 'en') {
      setStrings({});
    }
    const cached = await AsyncStorage.getItem(stringsKey(code));
    if (cached) setStrings(JSON.parse(cached));
    try {
      const res = await api<{ strings: Record<string, string> }>('/ui-strings', { query: { lang: code } });
      setStrings(res.strings);
      await AsyncStorage.setItem(stringsKey(code), JSON.stringify(res.strings));
    } catch {
      /* offline: keep cached / English */
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const saved = (await AsyncStorage.getItem(LANG_KEY)) ?? 'en';
      setLangState(saved);
      setApiLanguage(saved);
      void loadStrings(saved);
      try {
        setLanguages(await api<LanguageOption[]>('/languages'));
      } catch {
        /* keep defaults */
      }
    })();
  }, [loadStrings]);

  const setLang = useCallback(
    async (code: string) => {
      setLangState(code);
      setApiLanguage(code);
      await AsyncStorage.setItem(LANG_KEY, code);
      await loadStrings(code);
    },
    [loadStrings],
  );

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      languages,
      setLang,
      languageName: (code) => languages.find((l) => l.code === code)?.name ?? code,
      t: (key, vars) => {
        let s = strings[key] ?? UI_STRINGS_EN[key] ?? key;
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      },
    }),
    [lang, languages, setLang, strings],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}

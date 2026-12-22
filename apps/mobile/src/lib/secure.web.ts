/** On the web (PWA) there is no keychain; localStorage is the standard place. */
const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const secure = {
  get: async (k: string) => safe(() => localStorage.getItem(k), null),
  set: async (k: string, v: string) => safe(() => localStorage.setItem(k, v), undefined),
  remove: async (k: string) => safe(() => localStorage.removeItem(k), undefined),
};

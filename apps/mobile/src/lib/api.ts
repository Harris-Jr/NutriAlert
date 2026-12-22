import type { AuthTokens } from '@nutrialert/shared';
import { API_URL } from './config';
import { secure } from './secure';

const ACCESS = 'na.access';
const REFRESH = 'na.refresh';

let accessToken: string | null = null;
let language = 'en';
let refreshing: Promise<boolean> | null = null;
let onSignedOut: (() => void) | null = null;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

export const tokens = {
  async load() {
    accessToken = await secure.get(ACCESS);
    return { accessToken, refreshToken: await secure.get(REFRESH) };
  },
  async save(t: Pick<AuthTokens, 'accessToken' | 'refreshToken'>) {
    accessToken = t.accessToken;
    await secure.set(ACCESS, t.accessToken);
    await secure.set(REFRESH, t.refreshToken);
  },
  async clear() {
    accessToken = null;
    await secure.remove(ACCESS);
    await secure.remove(REFRESH);
  },
  has: () => !!accessToken,
};

export const setApiLanguage = (lang: string) => {
  language = lang;
};
export const setSignedOutHandler = (fn: () => void) => {
  onSignedOut = fn;
};

async function refreshTokens(): Promise<boolean> {
  const refreshToken = await secure.get(REFRESH);
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    await tokens.save((await res.json()) as AuthTokens);
    return true;
  } catch {
    return false;
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | undefined | null>;
}

export async function api<T>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const qs = new URLSearchParams({ lang: language });
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const headers: Record<string, string> = { 'X-App-Language': language };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}?${qs}`, {
      method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'No internet connection. Check your data or Wi-Fi and try again.');
  }

  if (res.status === 401 && accessToken && !retried) {
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    if (await refreshing) return api<T>(path, opts, true);
    await tokens.clear();
    onSignedOut?.();
  }
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const msg = (data as { message?: string | string[] })?.message;
    throw new ApiError(res.status, Array.isArray(msg) ? msg.join(', ') : msg || 'Something went wrong. Try again.', data);
  }
  return data as T;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const errorMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Try again.';

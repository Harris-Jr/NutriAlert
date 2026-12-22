import type { AuthTokens } from '@nutrialert/shared';

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

const ACCESS = 'na.admin.access';
const REFRESH = 'na.admin.refresh';
let refreshing: Promise<boolean> | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

export const session = {
  save(t: Pick<AuthTokens, 'accessToken' | 'refreshToken'>) {
    localStorage.setItem(ACCESS, t.accessToken);
    localStorage.setItem(REFRESH, t.refreshToken);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
  access: () => localStorage.getItem(ACCESS),
  refresh: () => localStorage.getItem(REFRESH),
};

async function doRefresh() {
  const refreshToken = session.refresh();
  if (!refreshToken) return false;
  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).catch(() => null);
  if (!res?.ok) return false;
  session.save(await res.json());
  return true;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; form?: FormData; query?: Query } = {},
  retried = false,
): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const headers: Record<string, string> = {};
  const token = session.access();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_URL}${path}${qs.size ? `?${qs}` : ''}`, {
    method: opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
    headers,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  if (res.status === 401 && token && !retried) {
    refreshing ??= doRefresh().finally(() => (refreshing = null));
    if (await refreshing) return api<T>(path, opts, true);
    session.clear();
    window.location.href = '/login';
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const errors = (data as { errors?: { path: string; message: string }[] })?.errors;
    const msg = errors?.length ? errors.map((e) => `${e.path}: ${e.message}`).join('; ') : (data as { message?: string })?.message;
    throw new ApiError(res.status, msg || `Request failed (${res.status})`, data);
  }
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

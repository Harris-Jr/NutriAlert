import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Fetching addresses that admins type in (RSS feeds) safely, so the server can't
 * be pointed at itself, the cloud metadata service or the private network.
 * https only, every resolved address must be public, redirects are refused, and
 * the body is capped.
 */
export class UnsafeUrlError extends Error {}

const MAX_BYTES = 2 * 1024 * 1024;

export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (isIP(v) === 4) {
    const [a, b] = v.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) ||           // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224                              // multicast and reserved
    );
  }
  if (v === '::' || v === '::1') return true;
  if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v);
}

export async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError('Not a valid web address');
  }
  if (url.protocol !== 'https:') throw new UnsafeUrlError('Feed address must start with https://');
  if (url.username || url.password) throw new UnsafeUrlError('Feed address must not contain a login');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new UnsafeUrlError('Feed address could not be found');
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new UnsafeUrlError('Feed address points to a private network');
  }
  return url;
}

export async function safeFetchText(raw: string, timeoutMs = 15_000): Promise<string> {
  const url = await assertPublicHttpsUrl(raw);
  const res = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
  });
  if (res.status >= 300 && res.status < 400) throw new UnsafeUrlError('Feed redirected; use its final address');
  if (!res.ok) throw new Error(`Feed answered ${res.status}`);
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('Feed is larger than 2 MB');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

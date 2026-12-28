// Writes dist/_headers with security headers for a built static site
// (Cloudflare Pages and Netlify read this file; other hosts: copy the values).
//
//   node scripts/security-headers.mjs <dist dir> <admin|pwa|landing>
//
// Inline scripts are allowed by their SHA-256 hash, worked out from the built
// HTML, so the Content-Security-Policy never needs 'unsafe-inline' for scripts.
// Re-run on every build (the build scripts do this) because hashes change.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [dirArg, profile] = process.argv.slice(2);
const PROFILES = ['admin', 'pwa', 'landing'];
if (!dirArg || !PROFILES.includes(profile)) {
  console.error(`Usage: node scripts/security-headers.mjs <dist dir> <${PROFILES.join('|')}>`);
  process.exit(1);
}
const dist = resolve(dirArg);
if (!existsSync(dist)) {
  console.error(`${dist} not found. Build the site first.`);
  process.exit(1);
}

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return htmlFiles(p);
    return name.endsWith('.html') ? [p] : [];
  });
}

// Hash every inline script the browser would run (JSON-LD data blocks don't run).
const hashes = new Set();
for (const file of htmlFiles(dist)) {
  const html = readFileSync(file, 'utf8');
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;
    if (/type\s*=\s*["']?application\/(ld\+)?json/i.test(attrs)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  if (/\son[a-z]+\s*=\s*["']/i.test(html.replace(/<script[\s\S]*?<\/script>/gi, ''))) {
    console.warn(`Warning: inline event handler in ${file}; it will be blocked by the CSP.`);
  }
}

// Where the app may send requests: its own origin plus the API's origin.
function originOf(url) {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null; // relative URL: same origin
  }
}
const api = originOf(process.env.VITE_API_URL || process.env.EXPO_PUBLIC_API_URL || process.env.PUBLIC_API_URL);
const connect = ["'self'", api].filter(Boolean).join(' ');

const scriptSrc = ["'self'", ...hashes].join(' ');
const csp = {
  admin: [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
  ],
  pwa: [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // React Native Web writes its styles into a <style> tag at runtime.
    "style-src 'self' 'unsafe-inline'",
    // Scan photos and lesson images come from signed storage links.
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "worker-src 'self'",
    "manifest-src 'self'",
  ],
  landing: [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
  ],
}[profile];
csp.push("object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", 'upgrade-insecure-requests');

const permissions = {
  admin: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  // The scanner uses the camera on the device itself.
  pwa: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  landing: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
}[profile];

const lines = [
  '/*',
  `  Content-Security-Policy: ${csp.join('; ')}`,
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  `  Permissions-Policy: ${permissions}`,
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
  '  Cross-Origin-Opener-Policy: same-origin',
];
if (profile === 'admin') lines.push('  X-Robots-Tag: noindex, nofollow');
if (profile === 'pwa') {
  // The service worker must always be fresh so updates reach people.
  lines.push('', '/sw.js', '  Cache-Control: no-cache');
}

writeFileSync(join(dist, '_headers'), lines.join('\n') + '\n');
console.log(`Security headers written to ${join(dist, '_headers')} (${hashes.size} inline script hash${hashes.size === 1 ? '' : 'es'})`);

// Runs after `expo export -p web`: stamps the service worker with a build
// version so every deploy replaces the old cached app shell.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const file = new URL('../dist/sw.js', import.meta.url);
if (!existsSync(file)) {
  console.error('dist/sw.js not found — did the web export run?');
  process.exit(1);
}
const version = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD_VERSION__', version));
console.log(`PWA ready in dist/ (service worker version ${version})`);

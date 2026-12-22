// Start in the same OS/WSL distribution as Nest. No remote inference hosts.
import {homedir} from "node:os";
import {join,delimiter} from "node:path";
process.env.PATH=join(homedir(),".nutrialert","ollama","bin")+delimiter+process.env.PATH;
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
const host = '127.0.0.1:11434';
const model = 'qwen3-vl:4b-instruct';
const env = { ...process.env, OLLAMA_HOST: host, OLLAMA_NO_CLOUD: '1' };
const file = new URL('../apps/backend/.env', import.meta.url);
const example = new URL('../apps/backend/.env.example', import.meta.url);
async function available() {
  try {
    return (
      await fetch('http://' + host + '/api/version', { redirect: 'error', signal: AbortSignal.timeout(1500) })
    ).ok;
  } catch {
    return false;
  }
}
let daemon;
try {
  if (spawnSync('ollama', ['--version'], { env }).error)
    throw Error(
      'Install Ollama from https://ollama.com/download in the backend environment, reopen the terminal and retry.',
    );
  if (!(await available())) {
    daemon = spawn('ollama', ['serve'], { env, stdio: 'inherit' });
    for (let i = 0; i < 40 && !(await available()); i++) await pause(500);
    if (!(await available())) throw Error('Ollama did not start. Check port 11434.');
  }
  // Reuse installed weights. Do not update the model silently on subsequent starts.
  if (spawnSync('ollama', ['show', model], { env }).status !== 0) {
    const pull = spawn('ollama', ['pull', model], { env, stdio: 'inherit' });
    const status = await new Promise((resolve, reject) => {
      pull.once('exit', resolve);
      pull.once('error', reject);
    });
    if (status !== 0) throw Error('Download failed. Check disk space and connectivity, then retry.');
  }
  const fresh = !existsSync(file);
  let contents = fresh
    ? readFileSync(example, 'utf8').replace(
        /^JWT_ACCESS_SECRET=.*$/m,
        'JWT_ACCESS_SECRET=' + randomBytes(48).toString('hex'),
      )
    : readFileSync(file, 'utf8');
  for (const [key, value] of Object.entries({
    AI_PROVIDER: 'ollama',
    OLLAMA_MODEL: model,
    ADMIN_QUIZ_PROVIDER: 'ollama',
  })) {
    const line = key + '=' + value;
    const re = new RegExp('^[ \\t]*(?:export +)?' + key + '[ \\t]*=.*$', 'gm');
    contents = re.test(contents) ? contents.replace(re, line) : contents.trimEnd() + '\n' + line + '\n';
  }
  writeFileSync(file, contents, { mode: 0o600 });
  console.log(
    'Local Qwen3-VL ready. Restart the backend. Environment variables exported in your shell take priority.',
  );
  if (fresh)
    console.log('Created apps/backend/.env. Configure database URLs and SEED_ADMIN_PASSWORD before seeding.');
  if (daemon) console.log('Keep this terminal open while using AI. Press Ctrl+C to stop Ollama.');
} catch (e) {
  daemon?.kill();
  console.error(e.message);
  process.exitCode = 1;
}

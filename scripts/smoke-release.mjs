// Démarre l'application empaquetée sans fenêtre, sur des données jetables, et attend qu'elle réponde.
// Usage : node scripts/smoke-release.mjs <exécutable>
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = 3297;
const exe = resolve(process.argv[2] ?? '');
const dataDir = mkdtempSync(join(tmpdir(), 'r-tracker-smoke-'));
const app = spawn(exe, ['--background'], {
  env: { ...process.env, STAGE_DATA_DIR: dataDir, XDG_CONFIG_HOME: dataDir, PORT: String(PORT), STAGE_NOTIFICATIONS: 'off' },
  stdio: 'inherit',
});

async function healthy() {
  try {
    return (await fetch(`http://localhost:${PORT}/api/health`, { signal: AbortSignal.timeout(1000) })).ok;
  } catch {
    return false;
  }
}

let ready = false;
for (let i = 0; i < 60 && !ready && app.exitCode === null; i++) {
  await new Promise((done) => setTimeout(done, 500));
  ready = await healthy();
}

const closed = app.exitCode === null ? new Promise((done) => app.once('close', done)) : null;
app.kill();
await closed;
rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
if (!ready) {
  console.error(`L’application n’a pas répondu : ${exe}`);
  process.exit(1);
}
console.info('L’application empaquetée démarre et répond.');

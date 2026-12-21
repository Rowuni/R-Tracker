// Captures du README (docs/) sur données fictives. Prérequis : npm run build.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 3398;
const BASE = `http://localhost:${PORT}`;
const TOKEN = randomBytes(32).toString('hex');
const SHOTS = [
  { file: 'tableau-de-bord.png', path: '/' },
  { file: 'pipeline.png', path: '/pipeline' },
  { file: 'tri.png', path: '/tri' },
  { file: 'profil.png', path: '/assistant', tab: { fr: 'Mon profil', en: 'My profile' } },
];

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {
      // pas encore démarré
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Le serveur de démonstration n’a pas démarré.');
}

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'server/index.ts', '--demo'], {
  env: { ...process.env, PORT: String(PORT), STAGE_NOTIFICATIONS: 'off', STAGE_API_TOKEN: TOKEN },
  stdio: 'inherit',
});

try {
  await waitForServer();
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  for (const lang of ['fr', 'en']) {
    const dir = lang === 'fr' ? 'docs' : join('docs', 'en');
    mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ locale: lang === 'fr' ? 'fr-FR' : 'en-US', viewport: { width: 1440, height: 900 } });
    await context.addInitScript((token) => localStorage.setItem('r-tracker:session', token), TOKEN);
    await context.addInitScript((value) => localStorage.setItem('r-tracker:lang', value), lang);
    const page = await context.newPage();
    for (const shot of SHOTS) {
      await page.goto(BASE + shot.path);
      await page.waitForLoadState('networkidle');
      if (shot.tab) await page.getByRole('tab', { name: shot.tab[lang] }).click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(dir, shot.file) });
      console.info(`${dir}/${shot.file}`);
    }
    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
}

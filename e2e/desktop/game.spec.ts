import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { skipDrawing } from '../no-gpu';

const EXE = process.env.R_TRACKER_EXE ? resolve(process.env.R_TRACKER_EXE) : undefined;
const PORT = 3299;

const OFFER = {
  '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Stage Développeur jeu',
  hiringOrganization: { '@type': 'Organization', name: 'Studio Mandarine' },
  jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Nantes' } },
};
/** Fausse annonce, qui essaie aussi de lire R-Tracker et d'ouvrir une fenêtre. */
const PAGE = `<!doctype html><title>Stage Développeur jeu</title><h1>Stage Développeur jeu</h1>
<script type="application/ld+json">${JSON.stringify(OFFER)}</script>
<a id="suite" href="/suite" target="_blank">Postuler</a>
<script>fetch('http://localhost:${PORT}/api/health',{mode:'no-cors'}).then(()=>{document.title='LU'},()=>{document.title='BLOQUÉ'})</script>`;

let dataDir = '';
let site: Server;
let app: ElectronApplication | null = null;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'r-tracker-game-'));
  site = createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('permissions-policy', 'publickey-credentials-get=*');
    res.end(req.url === '/suite' ? '<!doctype html><title>Formulaire</title>' : PAGE);
  });
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done));
});

test.afterEach(async () => {
  await app?.close().catch(() => undefined);
  app = null;
  site.close();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test('le navigateur du jeu attrape une offre, sans accès à R-Tracker', async () => {
  const env = { ...process.env, STAGE_DATA_DIR: dataDir, PORT: String(PORT), STAGE_NOTIFICATIONS: 'off', LANG: 'fr_FR.UTF-8' };
  app = await electron.launch(EXE ? { executablePath: EXE, args: ['--lang=fr'], env } : { args: [resolve('build', 'desktop'), '--lang=fr'], env });
  const page = await app.firstWindow();
  await page.waitForURL(`http://localhost:${PORT}/**`);
  await page.evaluate(() => localStorage.setItem('r-tracker:game', JSON.stringify({ met: true, time: 'day', music: false, sound: false })));
  await skipDrawing(page);
  await page.goto(`http://localhost:${PORT}/jeu`);
  await page.locator('.game[data-ready]').waitFor({ timeout: 40_000 });

  await page.evaluate(() => {
    const canvas = document.querySelector('canvas.touch-none') as HTMLCanvasElement & { engine: { events: { onAction: (action: object, spot: string) => void } } };
    canvas.engine.events.onAction({ type: 'panel', panel: 'browser' }, 'borne');
  });
  const address = page.getByRole('textbox', { name: 'Adresse ou recherche' });
  await address.fill(`http://127.0.0.1:${(site.address() as AddressInfo).port}/offre`);
  await address.press('Enter');
  const window = page.locator('[data-game-window]');
  await expect(window.getByRole('heading', { name: 'BLOQUÉ' })).toBeVisible({ timeout: 15_000 });

  const guest = await app.evaluate(async ({ webContents }) => {
    const view = webContents.getAllWebContents().find((c) => c.getType() === 'webview')!;
    return (await view.executeJavaScript('({ node: typeof require + typeof process, agent: navigator.userAgent })')) as { node: string; agent: string };
  });
  expect(guest.node).toBe('undefinedundefined');
  expect(guest.agent).not.toMatch(/electron|r-tracker/i);

  // Aucune clé d'accès : ni proposée par le site, ni demandée par une fenêtre de Windows.
  const passkey = await app.evaluate(async ({ webContents }) => {
    const view = webContents.getAllWebContents().find((c) => c.getType() === 'webview')!;
    return (await view.executeJavaScript("(async () => [typeof PublicKeyCredential, document.featurePolicy.allowsFeature('publickey-credentials-get'), await Promise.race([navigator.credentials.get({ publicKey: { challenge: new Uint8Array(16) } }).then(() => 'acceptée', (error) => error.name), new Promise((done) => setTimeout(done, 2000, 'attente'))])])()", true)) as unknown[];
  });
  expect(passkey).toEqual(['undefined', false, 'NotAllowedError']);

  await page.getByRole('button', { name: 'Attraper cette offre' }).click();
  await expect(page.getByLabel('Entreprise', { exact: true })).toHaveValue('Studio Mandarine');
  await expect(page.getByLabel('Poste', { exact: true })).toHaveValue('Stage Développeur jeu');
  if (process.env.GAME_SHOT) {
    // Laisse la page finir de se dérouler sur le carnet.
    await page.waitForTimeout(1500);
    await page.screenshot({ path: process.env.GAME_SHOT });
  }
  await page.getByRole('button', { name: 'Ajouter à la ville' }).click();
  await expect(page.getByText('Studio Mandarine ouvre ses portes en ville')).toBeVisible();

  // Un lien prévu pour une autre fenêtre reste dans celle du jeu.
  await app.evaluate(({ webContents }) => webContents.getAllWebContents().find((c) => c.getType() === 'webview')!.executeJavaScript("document.getElementById('suite').click()", true));
  await expect(window.getByRole('heading', { name: 'Formulaire' })).toBeVisible();
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);

  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await page.getByRole('button', { name: 'Plan de la ville' }).click();
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Studio Mandarine' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Le rappel de candidature reste sur la page de l'annonce ; ailleurs, seul son bouton suit.
  await page.evaluate(() => {
    interface Action { type: string; company: string; id: string }
    const canvas = document.querySelector('canvas.touch-none') as HTMLCanvasElement & { engine: { companies: { key: string; applications: { id: string }[] }[]; events: { onAction: (action: Action, spot: string) => void } } };
    const [company] = canvas.engine.companies;
    canvas.engine.events.onAction({ type: 'application', company: company.key, id: company.applications[0].id }, 'bureau');
  });
  await page.getByRole('button', { name: 'Postuler' }).click();
  const reminder = page.getByText('Vous postulez chez Studio Mandarine');
  await expect(reminder).toBeVisible({ timeout: 15_000 });
  await app.evaluate(({ webContents }) => webContents.getAllWebContents().find((c) => c.getType() === 'webview')!.executeJavaScript("document.getElementById('suite').click()", true));
  await expect(reminder).toBeHidden();
  await page.getByRole('button', { name: 'C’est envoyé !' }).click();
  await expect(page.getByRole('button', { name: 'J’ai un entretien' })).toBeVisible();
});

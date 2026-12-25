import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { resetData, statusOf, test } from './helpers';

/** L'API de l'extension, dans les fonctions exécutées par le navigateur. */
declare const chrome: {
  tabs: { query: (filter?: { url: string }) => Promise<{ id?: number; url?: string }[]> };
  storage: { local: { set: (items: Record<string, string | undefined>) => Promise<void> } };
};

/** L'extension construite, dans Chromium (Edge sous Windows). */
const EXTENSION = resolve('build', 'extension');

const OFFER_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Stage Data – Nébuleuse</title>
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Stage Data Engineer',
  hiringOrganization: { '@type': 'Organization', name: 'Nébuleuse' },
  jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Lyon' } },
  description: 'Pipelines de données et tableaux de bord.',
})}</script></head><body><h1>Stage Data Engineer</h1></body></html>`;

let site: Server;
let offerUrl: string;
let context: BrowserContext;
let worker: Worker;

test.beforeAll(async ({ baseURL }) => {
  site = createServer((_req, res) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(OFFER_PAGE));
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done));
  offerUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/offres/42`;

  context = await chromium.launchPersistentContext('', {
    channel: process.platform === 'win32' ? 'msedge' : 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // Le serveur de test n'est pas sur le port par défaut.
  await worker.evaluate((base) => chrome.storage.local.set({ base }), baseURL);
});

test.afterAll(async () => {
  await context?.close();
  site?.close();
});

test.beforeEach(async ({ request }) => {
  await resetData(request);
  const { pairingCode } = (await (await request.get('/api/system/extension')).json()).data as { pairingCode: string };
  await worker.evaluate((token) => chrome.storage.local.set({ token }), pairingCode);
});

async function openPopup(): Promise<Page> {
  const offer = await context.newPage();
  await offer.goto(offerUrl);
  const tabId = await worker.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, offerUrl);
  const popup = await context.newPage();
  // Ouverte dans un onglet, la fenêtre doit viser celui de l'offre.
  // Les valeurs passent en argument : aucun code n'est construit à partir d'elles.
  await popup.addInitScript(
    (tab) => {
      chrome.tabs.query = async () => [tab];
    },
    { id: Number(tabId), url: offerUrl },
  );
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  return popup;
}

test('l’extension lit l’offre, l’ajoute à trier, puis la fait passer à « Postulée »', async ({ request }) => {
  const popup = await openPopup();
  await expect(popup.getByLabel('Entreprise *')).toHaveValue('Nébuleuse');
  await expect(popup.getByLabel('Poste')).toHaveValue('Stage Data Engineer');
  await expect(popup.getByLabel('Lieu')).toHaveValue('Lyon');
  await popup.getByRole('button', { name: 'Ajouter à « À trier »' }).click();
  await expect(popup.getByText('Offre ajoutée à « À trier »')).toBeVisible();

  const apps = (await (await request.get('/api/applications')).json()).data as { id: string; company: string; url: string }[];
  expect(apps).toHaveLength(1);
  expect(apps[0]).toMatchObject({ company: 'Nébuleuse', url: offerUrl });
  expect(await statusOf(request, apps[0].id)).toBe('to_sort');

  const again = await openPopup();
  await expect(again.getByText('Cette offre est déjà suivie')).toBeVisible();
  await again.getByRole('button', { name: 'J’ai postulé' }).click();
  await expect(again.getByText('Candidature passée dans « Postulée »')).toBeVisible();
  await expect.poll(() => statusOf(request, apps[0].id)).toBe('applied');
});

test('l’extension copie une réponse toute prête, et ne montre rien s’il n’y en a pas', async ({ request }) => {
  const empty = await openPopup();
  await expect(empty.getByLabel('Entreprise *')).toHaveValue('Nébuleuse');
  await expect(empty.getByText('Mes réponses')).toBeHidden();

  expect((await request.post('/api/answers', { data: { label: 'Disponibilité', text: 'Dès le 1er mars.' } })).ok()).toBeTruthy();
  const popup = await openPopup();
  await popup.getByText('Mes réponses').click();
  await popup.getByRole('button', { name: 'Disponibilité' }).click();
  await expect(popup.getByRole('button', { name: /copié/ })).toBeVisible();
});

test('R-Tracker fermé avant « Ouvrir » : l’extension le dit, sans ouvrir d’onglet', async () => {
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Ajouter à « À trier »' }).click();
  await popup.route('**/api/extension/**', (route) => route.abort());
  const tabs = context.pages().length;
  await popup.getByRole('button', { name: 'Ouvrir R-Tracker' }).click();
  await expect(popup.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  expect(context.pages()).toHaveLength(tabs);
});

test('application trop ancienne pour « Ouvrir » : l’extension ouvre un onglet', async () => {
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Ajouter à « À trier »' }).click();
  await popup.route('**/api/extension/open', (route) =>
    route.fulfill({ status: 404, json: { success: false, error: { message: 'Route inconnue' } } }),
  );
  const tab = context.waitForEvent('page');
  await popup.getByRole('button', { name: 'Ouvrir R-Tracker' }).click();
  await expect(await tab).toHaveURL(/\/pipeline\?app=/);
});

test('non appairée, l’extension demande le code affiché dans les paramètres', async ({ page, request }) => {
  await worker.evaluate(`chrome.storage.local.remove('token')`);
  const popup = await openPopup();
  await expect(popup.getByText('Reliez l’extension à R-Tracker')).toBeVisible();
  await popup.getByLabel('Code d’appairage').fill('mauvais-code');
  await popup.getByRole('button', { name: 'Relier' }).click();
  await expect(popup.getByRole('alert')).toHaveText('Code refusé : copiez de nouveau celui affiché dans R-Tracker.');

  await page.goto('/parametres');
  const code = (await page.getByTestId('pairing-code').textContent())!;
  await popup.getByLabel('Code d’appairage').fill(code);
  await popup.getByRole('button', { name: 'Relier' }).click();
  await expect(popup.getByLabel('Entreprise *')).toHaveValue('Nébuleuse');
  expect((await (await request.get('/api/applications')).json()).data).toEqual([]);
});

test('application arrêtée : l’extension le dit et propose de saisir son adresse', async () => {
  await worker.evaluate(`chrome.storage.local.set({ base: 'http://localhost:9' })`);
  try {
    const popup = await openPopup();
    await expect(popup.getByRole('textbox')).toHaveValue('http://localhost:9');
    await expect(popup.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  } finally {
    await worker.evaluate(`chrome.storage.local.remove('base')`);
  }
});

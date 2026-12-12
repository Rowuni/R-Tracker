import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { resetData, statusOf, test } from './helpers';

/**
 * L'extension réelle (build/extension, construite par le webServer de playwright.config.ts) dans Chromium :
 * elle lit une page d'offre servie ici, l'envoie à l'application de test et fait avancer la candidature.
 * Comme les autres tests : Edge sous Windows, Chromium de Playwright ailleurs (Chrome ne charge plus d'extension
 * en ligne de commande).
 */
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
  // L'application de test n'écoute pas sur le port par défaut : comme le ferait l'utilisateur dans la fenêtre.
  await worker.evaluate(`chrome.storage.local.set({ base: ${JSON.stringify(baseURL)} })`);
});

test.afterAll(async () => {
  await context?.close();
  site?.close();
});

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

/** La fenêtre de l'extension, comme après un clic sur son icône pendant la lecture de l'offre. */
async function openPopup(): Promise<Page> {
  const offer = await context.newPage();
  await offer.goto(offerUrl);
  const tabId = await worker.evaluate(`chrome.tabs.query({ url: ${JSON.stringify(offerUrl)} }).then(([tab]) => tab.id)`);
  const popup = await context.newPage();
  // Ouverte dans un onglet, la fenêtre se croirait active : on lui désigne l'onglet de l'offre.
  await popup.addInitScript({ content: `chrome.tabs.query = async () => [{ id: ${Number(tabId)}, url: ${JSON.stringify(offerUrl)} }];` });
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

  // Plus tard, sur la même page : l'offre est reconnue, et « J'ai postulé » la fait avancer.
  const again = await openPopup();
  await expect(again.getByText('Cette offre est déjà suivie')).toBeVisible();
  await again.getByRole('button', { name: 'J’ai postulé' }).click();
  await expect(again.getByText('Candidature passée dans « Postulée »')).toBeVisible();
  await expect.poll(() => statusOf(request, apps[0].id)).toBe('applied');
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

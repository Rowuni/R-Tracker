import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { addDays, toLocalISODate } from '../shared/dates';
import { CLIENT_HEADER } from '../shared/http';
import { column, createApplication, resetData, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('les données d’exemple déjà chargées sont signalées puis s’effacent en un clic', async ({ page, request }) => {
  await page.goto('/');
  await request.post('/api/backup/sample');
  await page.reload();
  const banner = page.getByRole('status').filter({ hasText: 'Données d’exemple.' });
  await expect(banner).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();

  await page.goto('/pipeline');
  await expect(banner).toBeVisible();
  await expect(column(page, 'Entretien').getByText('Ondine Eau')).toBeVisible();

  await banner.getByRole('button', { name: 'Tout effacer et commencer' }).click();
  await page.getByRole('dialog', { name: 'Effacer les données d’exemple ?' }).getByRole('button', { name: 'Tout effacer et commencer' }).click();
  await expect(page.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test('une nouvelle candidature signale une entreprise ou une offre déjà suivie', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Acme', position: 'Stage Data', status: 'applied' });
  await page.goto('/candidatures');
  await page.getByRole('button', { name: 'Nouvelle candidature' }).first().click();
  await page.getByLabel('Entreprise *').fill('ACME');
  const warning = page.getByRole('status').filter({ hasText: 'déjà' });
  await expect(warning).toContainText('Vous suivez déjà cette entreprise');
  await page.getByLabel('Poste').fill('stage data');
  await expect(warning).toContainText('Cette offre est peut-être déjà suivie');
  await warning.getByRole('button', { name: 'Ouvrir' }).click();
  await page.getByRole('dialog', { name: 'Abandonner les modifications ?' }).getByRole('button', { name: 'Abandonner' }).click();
  await expect(page).toHaveURL(new RegExp(`app=${id}`));
});

test('les entretiens à venir s’exportent vers un agenda (.ics)', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Ondine Eau', position: 'Stage Data', status: 'interview' });
  const day = addDays(toLocalISODate(new Date()), 2);
  await request.post(`/api/applications/${id}/events`, { data: { type: 'interview', date: `${day}T14:00`, title: 'Entretien technique' } });

  await page.goto('/');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Ajouter à l’agenda' }).click();
  const file = await (await download).path();
  const ics = await readFile(file, 'utf8');
  expect(ics).toContain('BEGIN:VEVENT');
  expect(ics).toContain(`DTSTART:${day.replaceAll('-', '')}T140000`);
  expect(ics).toContain('SUMMARY:Entretien technique · Ondine Eau');
});

test('les sauvegardes automatiques se font dans le dossier choisi et se restaurent', async ({ page, request }) => {
  const folder = await mkdtemp(join(tmpdir(), 'r-tracker-e2e-backups-'));
  try {
    await createApplication(request, { company: 'Acme', status: 'applied' });
    await page.goto('/parametres');
    const card = page.locator('#sauvegardes');
    await expect(card.getByRole('switch', { name: 'Sauvegarder automatiquement' })).toHaveAttribute('aria-checked', 'true');

    const options = page.getByRole('dialog', { name: 'Dossier et copie complète' });
    await card.getByRole('button', { name: 'Dossier et copie complète…' }).click();
    await options.getByRole('button', { name: 'Changer' }).click();
    await options.getByLabel('Chemin du dossier').fill(folder);
    await options.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(options.locator('code')).toHaveText(folder);
    await options.getByRole('button', { name: 'Fermer' }).click();
    await expect(options).toBeHidden();

    await expect(card.getByRole('img', { name: '1 jour sauvegardé sur les quatre dernières semaines' })).toBeVisible();

    const openList = () => card.getByRole('button', { name: 'Restaurer…' }).click();
    const copies = page.getByRole('dialog', { name: 'Sauvegardes disponibles' });
    const list = copies.getByRole('list', { name: 'Sauvegardes disponibles' });
    await openList();
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText('1 candidature');
    expect((await readdir(folder)).filter((f) => f.startsWith('r-tracker-'))).toHaveLength(1);
    await copies.getByRole('button', { name: 'Fermer' }).click();

    await card.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(page.getByText('Rien n’a changé depuis la dernière sauvegarde.')).toBeVisible();

    await createApplication(request, { company: 'Bêta', status: 'applied' });
    await page.reload();
    await openList();
    await list.getByRole('button', { name: 'Restaurer' }).first().click();
    const dialog = page.getByRole('dialog', { name: /Restaurer la sauvegarde du/ });
    await expect(dialog).toContainText('2 candidatures');
    await dialog.getByRole('button', { name: 'Restaurer' }).click();
    await expect(page.getByText('Restauration terminée : 1 candidature')).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list).toContainText('2 candidatures');
  } finally {
    await request.put('/api/backup/auto', { data: { dir: null } });
    await rm(folder, { recursive: true, force: true });
  }
});

test('les notifications et le dossier des données apparaissent dans les paramètres', async ({ page }) => {
  await page.goto('/parametres');
  await expect(page.getByText('Les notifications ne sont pas disponibles sur ce système.')).toBeVisible();
  await page.getByRole('button', { name: 'Dossier et copie complète…' }).click();
  await expect(page.getByText('Fichier des données :')).toContainText('e2e.db');
});

test('l’extension de navigateur se télécharge, ajoute des offres à trier et apparaît comme installée', async ({ page, request }) => {
  const archive = await request.get('/r-tracker-extension.zip');
  expect(archive.ok()).toBeTruthy();
  expect((await archive.body()).subarray(0, 2).toString()).toBe('PK');

  const { pairingCode } = (await (await request.get('/api/system/extension')).json()).data as { pairingCode: string };
  const extension = { Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop', [CLIENT_HEADER]: pairingCode };
  const res = await request.post('/api/extension/offers', { headers: extension, data: { offer: { company: 'Ondine Eau', position: 'Stage Data', source: 'LinkedIn' } } });
  expect(res.status()).toBe(201);

  await page.goto('/tri');
  await expect(page.getByText('Ondine Eau').first()).toBeVisible();
  await page.goto('/parametres');
  await expect(page.getByRole('status').filter({ hasText: 'Extension installée' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Télécharger l’extension' })).toHaveAttribute('href', '/r-tracker-extension.zip');
});

test('la page À propos donne la version, la licence et le contact', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'À propos' }).click();
  await expect(page.getByText(/^Version \d+\.\d+\.\d+$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mises à jour' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Lire la licence' })).toHaveAttribute('href', /\/blob\/main\/LICENSE$/);
  await expect(page.getByRole('link', { name: 'contactrowuni@gmail.com' })).toHaveAttribute('href', 'mailto:contactrowuni@gmail.com');
  await page.getByRole('button', { name: 'Relancer la visite guidée' }).click();
  await expect(page.locator('[data-tour-card]')).toContainText('Bienvenue');
});

test('la page À propos raconte l’histoire de R-Tracker, et chaque nouveauté mène à sa page', async ({ page }) => {
  await page.goto('/a-propos');
  await expect(page.getByRole('heading', { name: 'Histoire du R-Tracker' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Les grandes étapes' }).getByRole('listitem')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Politique de confidentialité' })).toHaveAttribute('href', /\/blob\/main\/PRIVACY\.md$/);
  await page.getByRole('list', { name: 'Nouveautés' }).getByRole('link', { name: 'Dix couleurs de plus' }).click();
  await expect(page.getByRole('heading', { name: 'Apparence' })).toBeInViewport();
});

test('une page longue n’affiche qu’une seule barre de défilement', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  for (const [path, title] of [['/a-propos', 'À propos'], ['/parametres', 'Paramètres']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
    expect(overflow, path).toBe(0);
  }
});

test('l’adresse se copie, et le journal des erreurs s’ouvre depuis la page À propos', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/system', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, data: { ...body.data, errorLog: true } } });
  });
  let opened = 0;
  await page.route('**/api/system/log/open', (route) => {
    opened += 1;
    return route.fulfill({ json: { success: true, data: { opened: true } } });
  });
  await page.goto('/a-propos');
  await page.getByRole('button', { name: 'Copier l’adresse' }).click();
  await expect(page.getByText('Adresse copiée')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('contactrowuni@gmail.com');
  await page.getByRole('button', { name: 'Ouvrir le journal des erreurs' }).click();
  await expect.poll(() => opened).toBe(1);
});

test('les mises à jour se règlent dans les paramètres, et une vérification impossible est signalée', async ({ page }) => {
  await page.route('**/api/system/updates/check', (route) => route.fulfill({
    json: { success: true, data: { current: '2.1.0', enabled: false, checkedAt: null, latest: null, available: false, failed: true, installable: false } },
  }));
  await page.goto('/parametres');
  await expect(page.getByRole('switch', { name: 'Vérifier les mises à jour automatiquement' })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Vérifier maintenant' }).click();
  await expect(page.getByText('Impossible de vérifier pour le moment')).toBeVisible();
});

test.describe('en anglais', () => {
  test.use({ locale: 'en-US' });

  test('l’interface suit la langue du navigateur et se change dans les paramètres', async ({ page, request }) => {
    await createApplication(request, { company: 'Acme', status: 'applied' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.goto('/pipeline');
    await expect(column(page, 'To sort')).toBeVisible();
    await expect(column(page, 'Applied').getByText('Acme')).toBeVisible();
    await expect.poll(async () => (await (await request.get('/api/settings')).json()).data.language).toBe('en');

    await page.goto('/parametres');
    await page.getByRole('tab', { name: 'Français' }).click();
    await expect(page.getByRole('heading', { name: 'Paramètres', level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});

test('les données plus récentes d’un autre ordinateur se reprennent depuis le bandeau', async ({ page, request }) => {
  const folder = await mkdtemp(join(tmpdir(), 'r-tracker-e2e-sync-'));
  try {
    await createApplication(request, { company: 'Acme', status: 'applied' });
    await request.put('/api/backup/auto', { data: { dir: folder } });
    const { data: backup } = await (await request.get('/api/backup')).json();
    const exportedAt = new Date(Date.now() + 60_000).toISOString();
    const applications = [...backup.applications, { ...backup.applications[0], id: crypto.randomUUID(), company: 'Globex' }];
    const copy = { ...backup, exportedAt, applications, device: { id: 'ffffff', name: 'PC-Portable', basedOn: null } };
    await writeFile(join(folder, `r-tracker-${toLocalISODate(new Date())}.ffffff.json`), JSON.stringify(copy));

    await page.goto('/');
    const banner = page.getByRole('status').filter({ hasText: 'Données plus récentes sur PC-Portable.' });
    await expect(banner).toContainText('vos candidatures ont aussi changé ici');
    await banner.getByRole('button', { name: 'Reprendre ces données' }).click();
    const dialog = page.getByRole('dialog', { name: 'Remplacer les données de cet ordinateur ?' });
    await expect(dialog).toContainText('2 candidatures');
    await dialog.getByRole('button', { name: 'Remplacer' }).click();
    await expect(page.getByText('Données de PC-Portable reprises')).toBeVisible();
    await expect(banner).toBeHidden();
    const { data: apps } = await (await request.get('/api/applications')).json();
    expect(apps.map((a: { company: string }) => a.company).sort()).toEqual(['Acme', 'Globex']);
  } finally {
    await request.put('/api/backup/auto', { data: { dir: null } });
    await rm(folder, { recursive: true, force: true });
  }
});

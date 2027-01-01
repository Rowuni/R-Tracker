import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { todayISO } from '../shared/dates';
import { createApplication, resetData, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('la visite guidée fait créer, retrouver et trier une candidature, puis ouvre les paramètres', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutoriel' }).click();
  const card = page.locator('[data-tour-card]');
  // La fiche ouverte masque la bulle aux lecteurs d'écran : ses boutons se cherchent par leur texte.
  const button = (name: string) => card.locator('button', { hasText: name });
  const next = () => button('Suivant').click();
  const menu = (name: string | RegExp) => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name });
  await button('Commencer').click();
  await expect(card).toContainText('Le tableau de bord');
  await next();
  await expect(card).toContainText('Le menu');
  await next();

  await expect(card).toContainText('Créez votre première candidature');
  await page.getByRole('button', { name: 'Nouvelle candidature' }).first().click();
  await expect(card).toContainText('L’entreprise');
  const company = page.locator('#f-company');
  await company.pressSequentially('Visite SA', { delay: 60 });
  await expect(card).toContainText('Le reste de la fiche');
  await expect(company).toHaveValue('Visite SA');
  // Pendant la visite, la candidature va forcément dans « À trier ».
  await expect(page.getByLabel('Statut')).toBeDisabled();
  await expect(page.getByLabel('Statut')).toHaveValue('to_sort');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();

  await expect(card).toContainText('Ouvrez le pipeline');
  await button('Précédent').click();
  await expect(card).toContainText('Le reste de la fiche');
  await expect(page.locator('#f-company')).toHaveValue('Visite SA');
  await next();
  await expect(page.getByRole('dialog', { name: 'Ouvrez le pipeline' })).toBeVisible();
  await menu('Pipeline').click();
  await expect(page.getByRole('dialog', { name: 'Votre candidature' })).toBeVisible();
  await next();
  await expect(card).toContainText('Ouvrez le suivi');
  await page.getByRole('tab', { name: /^Suivi/ }).click();
  await expect(card).toContainText('Gardez la trace de chaque échange');
  await next();
  await expect(card).toContainText('Des colonnes à votre image');
  await next();

  await menu('Recherche IA').click();
  await expect(card).toContainText('Trouver des offres avec une IA');
  await next();
  await expect(card).toContainText('L’importance de chaque critère');
  await next();
  await menu(/Offres à trier/).click();

  await expect(card).toContainText('Triez votre offre');
  await expect(page.getByRole('heading', { name: 'Visite SA' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(card).toContainText('Ouvrez les paramètres');
  const apps = (await (await request.get('/api/applications')).json()).data as { company: string; status: string }[];
  expect(apps.find((a) => a.company === 'Visite SA')?.status).toBe('to_apply');

  await menu(/Paramètres/).click();
  await expect(card).toContainText('Paramètres : suivi et objectifs');
  await next();
  await expect(card).toContainText('Paramètres : apparence');
  await next();
  await expect(card).toContainText('Paramètres : format des dates');
  await expect(card).toContainText('AAAA/MM/JJ');
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await button('La garder').click();
  await expect(card).toHaveCount(0);
});

test('une page devenue introuvable après une mise à jour propose de recharger', async ({ page }) => {
  // Simule une page renommée par une mise à jour pendant que l'onglet est ouvert.
  await page.route('**/assets/pipeline-page-*.js', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await page.getByRole('link', { name: 'Pipeline' }).first().click();
  await expect(page.getByText('Cette page n’a pas pu s’afficher')).toBeVisible();
  await page.unroute('**/assets/pipeline-page-*.js');
  await page.getByRole('button', { name: 'Recharger' }).click();
  await expect(page.getByRole('heading', { name: 'Pipeline', level: 1 })).toBeVisible();
});

test('une nouvelle version s’installe d’un clic, puis la page se recharge sur l’application relancée', async ({ page }) => {
  // L'exécutable et GitHub sont simulés.
  let version = '2.1.0';
  let installed = false;
  const ok = (data: unknown) => ({ json: { success: true, data } });
  await page.route('**/api/system/updates', (route) =>
    route.fulfill(ok({
      current: version,
      enabled: true,
      checkedAt: '2026-12-13T09:00:00.000Z',
      latest: { version: '2.2.0', url: 'https://github.com/exemple/stage/releases/tag/v2.2.0', publishedAt: null },
      available: !installed,
      failed: false,
      installable: true,
    })),
  );
  await page.route('**/api/system/updates/install', (route) => {
    installed = true;
    setTimeout(() => (version = '2.2.0'), 1_500);
    return route.fulfill(ok({ version: '2.2.0' }));
  });
  await page.route('**/api/system', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: { version: string } };
    await route.fulfill({ response, json: { ...body, data: { ...body.data, version } } });
  });

  // Fenêtre basse : le point du menu n'entraîne pas la page plus bas que son titre.
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Paramètres (Mise à jour disponible)' }).click();
  await expect(page).toHaveURL(/\/parametres$/);
  await expect(page.getByRole('heading', { name: 'Paramètres', level: 1 })).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Voir les nouveautés' })).toHaveAttribute('href', /releases\/tag\/v2\.2\.0$/);
  await page.getByRole('button', { name: 'Installer la version 2.2.0' }).click();
  await expect(page.getByRole('button', { name: 'Redémarrage…' })).toBeDisabled();
  await expect(page.getByText('R-Tracker 2.2.0 est installé.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('La version 2.2.0 est disponible')).toBeHidden();
});

test('la couleur de l’application se change et reste après rechargement', async ({ page }) => {
  await page.goto('/parametres');
  await page.getByRole('radio', { name: 'Océan' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'ocean');
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  expect(await accent()).toBe('#1d64d8');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'ocean');
  await expect(page.getByRole('radio', { name: 'Océan' })).toHaveAttribute('aria-checked', 'true');
});

test('le tri compte pour l’objectif de la semaine, une seule fois par offre', async ({ page, request }) => {
  await request.put('/api/settings', { data: { weeklyTriageGoal: 3 } });
  const id = await createApplication(request, { company: 'Acme', status: 'to_sort', interest: 3 });
  await createApplication(request, { company: 'Globex', status: 'to_sort', interest: 2 });
  await page.goto('/tri');
  await expect(page.getByText('0 / 3 cette semaine')).toBeVisible();

  await page.keyboard.press('5');
  await expect.poll(async () => (await (await request.get(`/api/applications/${id}`)).json()).data.interest).toBe(5);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('1 / 3 cette semaine')).toBeVisible();

  await page.keyboard.press('z');
  await expect(page.getByText('0 / 3 cette semaine')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acme', level: 2 })).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('1 / 3 cette semaine')).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('meter', { name: 'Offres triées' })).toHaveAttribute('aria-valuenow', '1');
});

test('le pipeline exporte les candidatures affichées', async ({ page, request }) => {
  await createApplication(request, { company: 'Initrode', status: 'applied' });
  await createApplication(request, { company: 'Hooli', status: 'interview' });
  await page.goto('/pipeline');
  await page.getByLabel('Filtrer').fill('Hooli');
  await page.getByRole('button', { name: 'Exporter' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exporter' });
  await expect(dialog).toContainText('filtres appliqués');
  await expect(dialog).toContainText('1 candidature');
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /CSV/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^candidatures_.*\.csv$/);
});

test('le relevé pour France Travail se télécharge en PDF, sans les candidatures non datées', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Initrode', status: 'applied' });
  expect((await request.post(`/api/applications/${id}/events`, { data: { type: 'follow_up', date: todayISO() } })).ok()).toBeTruthy();
  // Un import garde une candidature envoyée sans date.
  expect((await request.post('/api/applications/bulk', { data: { applications: [{ company: 'Hooli', status: 'applied' }, { company: 'Umbrella', status: 'rejected' }] } })).ok()).toBeTruthy();

  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Relevé pour France Travail/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Relevé pour France Travail' });
  await expect(dialog).toContainText('Ce relevé ne suffit pas comme preuve.');
  await expect(dialog).toContainText('Envoi sans date, absent du relevé : 1 candidature.');
  await expect(dialog).toContainText('Refus ou abandon sans date d’envoi, absent du relevé : 1 candidature.');

  const submit = dialog.getByRole('button', { name: 'Télécharger le PDF' });
  await expect(submit).toBeEnabled();
  await expect(dialog.getByRole('status')).toBeEmpty();
  await dialog.getByLabel('Fin de la période').fill('2000/01/01');
  await expect(dialog.getByRole('status')).toHaveText('La date de fin doit suivre la date de début.');
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Fin de la période').fill(todayISO().replaceAll('-', '/'));

  const [download] = await Promise.all([page.waitForEvent('download'), submit.click()]);
  expect(download.suggestedFilename()).toMatch(/^releve-recherche-emploi_.*\.pdf$/);
  const file = readFileSync(await download.path());
  expect(file.subarray(0, 5).toString()).toBe('%PDF-');
  await expect(dialog).toBeHidden();
});

test('le relevé dessine les textes absents de la police du PDF', async ({ page, request }) => {
  await createApplication(request, { company: 'Initrode', status: 'applied' });
  const imagesInReport = async () => {
    await page.goto('/import?vue=export');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger le PDF' }).click()]);
    return readFileSync(await download.path(), 'latin1').split('/Subtype /Image').length - 1;
  };
  expect(await imagesInReport()).toBe(0);
  await createApplication(request, { company: '株式会社サンプル', position: 'Junior → senior', location: 'شركة مثال', source: '\u200b', status: 'applied' });
  // Le PDF peut ranger la transparence d'une image dans une deuxième.
  expect(await imagesInReport()).toBeGreaterThanOrEqual(3);
});

test('la page Importer / Exporter donne le relevé et les fichiers, sans perdre l’import en cours', async ({ page, request }) => {
  await page.goto('/import');
  await page.getByRole('tab', { name: 'Exporter' }).click();
  await expect(page.getByText('Aucune candidature à exporter')).toBeVisible();
  // Elle contient toutes les recherches : proposée même quand celle qui est ouverte est vide.
  await expect(page.getByRole('button', { name: 'Télécharger', exact: true })).toBeVisible();

  await createApplication(request, { company: 'Initrode', status: 'applied' });
  await page.goto('/import');
  await page.getByLabel('Texte à importer').fill('Entreprise\tPoste\nAcme\tStage Data');
  await page.getByRole('tab', { name: 'Exporter' }).click();
  await page.getByRole('tab', { name: 'Importer' }).click();
  await page.getByRole('button', { name: 'Analyser le texte collé' }).click();
  await expect(page.getByRole('button', { name: 'Importer 1' })).toBeVisible();
  await page.getByRole('tab', { name: 'Exporter' }).click();
  await expect(page.getByRole('button', { name: 'Changer de fichier' })).toBeHidden();

  // Le relevé reste ouvert après un téléchargement : on peut en refaire un.
  const submit = page.getByRole('button', { name: 'Télécharger le PDF' });
  for (let i = 0; i < 2; i++) {
    const [pdf] = await Promise.all([page.waitForEvent('download'), submit.click()]);
    expect(pdf.suggestedFilename()).toMatch(/^releve-recherche-emploi_.*\.pdf$/);
  }
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV (.csv)' }).click()]);
  expect(readFileSync(await csv.path(), 'utf8')).toContain('Initrode');

  await page.getByLabel('Nom et prénom').fill('Camille Exemple');
  await page.getByRole('tab', { name: 'Importer' }).click();
  await expect(page.getByRole('button', { name: 'Importer 1' })).toBeVisible();
  await page.getByRole('tab', { name: 'Exporter' }).click();
  await expect(page.getByLabel('Nom et prénom')).toHaveValue('Camille Exemple');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger', exact: true }).click()]);
  expect(backup.suggestedFilename()).toMatch(/^sauvegarde_r-tracker_.*\.json$/);
  await page.getByRole('main').getByRole('link', { name: 'Paramètres → Dossier et copie complète' }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegardes' })).toBeInViewport();
});

test('désinstaller : annuler efface la confirmation tapée, la boîte se rouvre désarmée', async ({ page }) => {
  // La carte n'existe qu'avec l'application installée : l'état du système est simulé, et rien n'est envoyé.
  await page.route('**/api/system', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: object };
    const uninstall = { available: true, method: 'package', command: 'sudo apt remove r-tracker', dataFolder: '/home/a/.local/share/r-tracker', backupFolder: null, backupCopies: 0 };
    await route.fulfill({ response, json: { ...body, data: { ...body.data, uninstall } } });
  });
  let sent = false;
  await page.route('**/api/system/uninstall', (route) => {
    sent = true;
    return route.abort();
  });

  await page.goto('/parametres#danger');
  const open = () => page.getByRole('button', { name: 'Désinstaller…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Désinstaller R-Tracker ?' });
  const dataSwitch = dialog.getByRole('switch', { name: /Supprimer aussi mes données/ });
  const confirmation = dialog.getByRole('textbox', { name: 'Confirmation' });

  for (const close of [
    () => dialog.getByRole('button', { name: 'Annuler' }).click(),
    () => page.keyboard.press('Escape'),
    () => dialog.getByRole('button', { name: 'Fermer' }).click(),
  ]) {
    await open();
    await expect(dataSwitch).toHaveAttribute('aria-checked', 'false');
    await dataSwitch.click();
    await confirmation.fill('SUPPRIMER');
    await expect(dialog.getByRole('button', { name: 'Désinstaller', exact: true })).toBeEnabled();
    await close();
    await expect(dialog).toBeHidden();
  }
  await open();
  await expect(dataSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(confirmation).toHaveCount(0);
  expect(sent).toBe(false);
});

test('tout supprimer : annuler efface la confirmation tapée, la boîte se rouvre désarmée', async ({ page }) => {
  let sent = false;
  await page.route('**/api/backup/reset', (route) => {
    sent = true;
    return route.abort();
  });
  await page.goto('/parametres#danger');
  const dialog = page.getByRole('dialog', { name: 'Supprimer toutes les données ?' });
  const confirmation = dialog.getByRole('textbox', { name: 'Confirmation' });
  const erase = dialog.getByRole('button', { name: 'Supprimer définitivement' });

  for (const close of [
    () => dialog.getByRole('button', { name: 'Annuler' }).click(),
    () => page.keyboard.press('Escape'),
    () => dialog.getByRole('button', { name: 'Fermer' }).click(),
  ]) {
    await page.getByRole('button', { name: 'Tout supprimer' }).click();
    await expect(confirmation).toHaveValue('');
    await expect(erase).toBeDisabled();
    await confirmation.fill('SUPPRIMER');
    await expect(erase).toBeEnabled();
    await close();
    await expect(dialog).toBeHidden();
  }
  expect(sent).toBe(false);
});

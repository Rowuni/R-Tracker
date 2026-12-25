import { expect } from '@playwright/test';
import { createApplication, resetData, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('la visite guidée fait créer, retrouver et trier une candidature, puis ouvre les paramètres', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Commencer la visite guidée' }).click();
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

  await page.goto('/a-propos');
  await expect(page.getByText('La version 2.2.0 est disponible')).toBeVisible();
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

test('les filtres et les onglets restent dans l’adresse après un rechargement', async ({ page, request }) => {
  await createApplication(request, { company: 'Initrode', status: 'applied', source: 'LinkedIn', tags: ['data'] });
  await createApplication(request, { company: 'Hooli', status: 'interview', source: 'Indeed' });

  await page.goto('/candidatures');
  await page.getByLabel('Statut').selectOption('applied');
  await page.getByLabel('Filtrer les candidatures').fill('init');
  await expect(page).toHaveURL(/q=init/);
  await page.getByRole('button', { name: 'Entreprise', exact: true }).click();
  await expect(page).toHaveURL(/tri=company/);
  await page.reload();
  await expect(page.getByLabel('Filtrer les candidatures')).toHaveValue('init');
  await expect(page.getByLabel('Statut')).toHaveValue('applied');
  await expect(page.getByRole('columnheader', { name: 'Entreprise', exact: true })).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByRole('row', { name: /Hooli/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect(page.getByRole('row', { name: /Hooli/ })).toBeVisible();
  await expect(page).not.toHaveURL(/q=|statut=/);

  await page.goto('/pipeline');
  await page.getByLabel('Filtrer').fill('Hooli');
  await expect(page).toHaveURL(/q=Hooli/);
  await page.reload();
  await expect(page.locator('[data-tour="card"]')).toHaveCount(1);

  await page.locator('[data-tour="card"]').click();
  await page.getByRole('tab', { name: /^Suivi/ }).click();
  await page.reload();
  await expect(page.getByRole('tab', { name: /^Suivi/ })).toHaveAttribute('aria-selected', 'true');

  await page.goto('/statistiques');
  await page.getByRole('tab', { name: 'Étiquettes' }).click();
  await page.reload();
  await expect(page.getByRole('row', { name: /data/ })).toBeVisible();
});

test('le tableau de bord masque les objectifs désactivés et ouvre une fiche depuis toute la ligne', async ({ page, request }) => {
  await request.put('/api/settings', { data: { weeklyTriageGoal: 0 } });
  const id = await createApplication(request, { company: 'Acme', status: 'interview', nextActionAt: '2026-01-05', nextAction: 'Rendre le dossier' });
  await page.goto('/');
  await expect(page.getByRole('meter', { name: 'Candidatures envoyées' })).toBeVisible();
  await expect(page.getByRole('meter', { name: 'Offres triées' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Entretiens à venir' })).toHaveCount(0);
  const row = page.getByRole('listitem').filter({ hasText: 'Rendre le dossier' });
  const box = (await row.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + 4);
  await expect(page).toHaveURL(new RegExp(`app=${id}`));
});

test('un filtre effacé depuis le menu ne revient pas avec une frappe en attente', async ({ page, request }) => {
  await createApplication(request, { company: 'Initech', status: 'applied' });
  await createApplication(request, { company: 'Acme', status: 'applied' });
  await page.goto('/candidatures?q=init');
  await expect(page.getByRole('button', { name: 'Acme', exact: true })).toHaveCount(0);
  await page.getByLabel('Filtrer les candidatures').fill('initech');
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Candidatures' }).click();
  // Plus long que le délai d'écriture dans l'adresse.
  await page.waitForTimeout(500);
  expect(new URL(page.url()).search).toBe('');
  await expect(page.getByLabel('Filtrer les candidatures')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Acme', exact: true })).toBeVisible();
});

test('au clavier, une fiche s’ouvre depuis la liste et l’aide d’un champ s’affiche', async ({ page, request }) => {
  await createApplication(request, { company: 'Acme', status: 'applied' });
  await page.goto('/candidatures');
  await page.getByRole('button', { name: 'Acme', exact: true }).press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Détail de la candidature' });
  await expect(sheet).toBeVisible();
  const help = sheet.getByRole('button', { name: 'Aide' }).first();
  await expect(sheet.getByRole('tooltip')).toHaveCount(0);
  await help.focus();
  await expect(sheet.getByRole('tooltip')).toBeVisible();
});

test('une frappe suivie aussitôt de l’ouverture d’une fiche se retrouve avec « Retour »', async ({ page, request }) => {
  await createApplication(request, { company: 'Initech', status: 'applied' });
  for (const [path, label] of [['/candidatures', 'Filtrer les candidatures'], ['/pipeline', 'Filtrer']] as const) {
    await page.goto(path);
    const filter = page.getByLabel(label, { exact: true });
    await filter.fill('init');
    await page.getByText('Initech', { exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Détail de la candidature' })).toBeVisible();
    // Sans attendre, on reviendrait avant l'écriture différée du filtre.
    await expect(page).toHaveURL(/q=init/);
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/q=init/);
    await expect(filter).toHaveValue('init');
  }
});

test('au clavier, les statistiques expliquent un taux absent, et seulement s’il en manque un', async ({ page, request }) => {
  await createApplication(request, { company: 'Acme', status: 'applied', source: 'LinkedIn' });
  await page.goto('/statistiques');
  await page.getByRole('button', { name: 'Aide' }).focus();
  await expect(page.getByRole('tooltip')).toHaveText('Les taux s’affichent à partir de 3 candidatures envoyées.');
  await expect(page.getByRole('tooltip')).toBeVisible();

  await createApplication(request, { company: 'Hooli', status: 'applied', source: 'LinkedIn' });
  await createApplication(request, { company: 'Initech', status: 'applied', source: 'LinkedIn' });
  await page.reload();
  await expect(page.getByRole('row', { name: /LinkedIn/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aide' })).toHaveCount(0);
});

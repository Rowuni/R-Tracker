import { expect, type Locator, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { addDays, todayISO } from '../shared/dates';
import { column, createApplication, resetData, statusOf, test } from './helpers';

function xlsxBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Suivi');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }) as Buffer;
}

async function grab(page: Page, card: Locator): Promise<void> {
  await card.hover();
  await page.mouse.down();
}

async function moveOver(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error('Colonne introuvable');
  await page.mouse.move(box.x + box.width / 2, box.y + 250, { steps: 15 });
}

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('importe un fichier Excel avec détection des colonnes et des doublons', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  const file = xlsxBuffer([
    ['Société', 'Intitulé du poste', 'Statut', 'Date de candidature', 'Lien', 'Colonne perso'],
    ['Acme', 'Stage Backend', 'Envoyée', '03/11/2026', 'acme.com/jobs/1', 'x'],
    ['Initech', 'Stage Frontend', 'Entretien RH', '', '', ''],
    ['Globex', 'Stage Data', 'Refusé', '', '', ''],
    ['', 'Sans entreprise', '', '', '', ''],
  ]);

  await page.goto('/import');
  await page.setInputFiles('input[type="file"]', { name: 'suivi.xlsx', mimeType: 'application/octet-stream', buffer: file });

  await expect(page.getByText('suivi.xlsx')).toBeVisible();
  await expect(page.getByLabel('Champ pour la colonne Société')).toHaveValue('company');
  await expect(page.getByLabel('Champ pour la colonne Intitulé du poste')).toHaveValue('position');
  await expect(page.getByLabel('Champ pour la colonne Colonne perso')).toHaveValue('');
  await expect(page.getByText('prêtes à importer').locator('..')).toContainText('2');
  await expect(page.getByText('Doublon (même entreprise, poste et lieu), ignoré')).toBeVisible();

  await page.getByRole('button', { name: 'Importer 2' }).click();
  await expect(page.getByRole('heading', { name: 'Import terminé' })).toBeVisible();

  const apps = (await (await request.get('/api/applications')).json()).data as { company: string; status: string; appliedAt: string | null; url: string }[];
  const acme = apps.find((a) => a.company === 'Acme');
  expect(apps).toHaveLength(3);
  expect(acme).toMatchObject({ status: 'applied', appliedAt: '2026-11-03', url: 'https://acme.com/jobs/1' });
  expect(apps.find((a) => a.company === 'Initech')?.status).toBe('interview');

  await page.getByRole('link', { name: 'Voir le pipeline' }).click();
  await expect(column(page, 'Postulée').getByText('Acme', { exact: true })).toBeVisible();
  await expect(column(page, 'Postulée').getByRole('link', { name: 'Ouvrir l’offre sur acme.com' })).toBeVisible();
  await expect(column(page, 'Entretien').getByText('Initech')).toBeVisible();
});

test('crée une candidature au clavier puis consigne un entretien', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Bienvenue/ })).toBeVisible();
  await page.keyboard.press('n');

  const company = page.getByLabel('Entreprise *');
  await expect(company).toBeFocused();
  await company.fill('Hooli');
  await page.getByLabel('Poste').fill('Stage ML');
  await page.getByLabel('Statut').selectOption('applied');
  await page.getByRole('button', { name: 'Créer' }).click();

  await expect(page.getByRole('heading', { name: 'Hooli' })).toBeVisible();
  await page.getByRole('tab', { name: /Suivi/ }).click();
  await page.getByRole('radio', { name: 'Entretien' }).click();
  await page.getByLabel('Titre').fill('Entretien technique');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByText('Statut : Entretien')).toBeVisible();

  const apps = (await (await request.get('/api/applications')).json()).data as { id: string; appliedAt: string | null }[];
  expect(apps).toHaveLength(1);
  expect(apps[0].appliedAt).not.toBeNull();
  expect(await statusOf(request, apps[0].id)).toBe('interview');
});

test('saisit les dates au format AAAA/MM/JJ, sans ambiguïté entre jour et mois', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Initech', status: 'applied', deadline: '2026-03-07' });
  await page.goto('/pipeline');
  await column(page, 'Postulée').getByText('Initech').click();

  const deadline = page.getByLabel('Date limite de candidature');
  await expect(deadline).toHaveValue('2026/03/07');

  const start = page.getByLabel('Date de début');
  await start.fill('2026/9/1');
  await start.blur();
  await expect(start).toHaveValue('2026/09/01');

  await deadline.fill('07/03/2026');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Date invalide (format AAAA/MM/JJ)')).toBeVisible();

  await deadline.fill('2026/04/15');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Modifications enregistrées')).toBeVisible();
  const saved = (await (await request.get(`/api/applications/${id}`)).json()).data;
  expect(saved).toMatchObject({ startDate: '2026-09-01', deadline: '2026-04-15' });

  await page.getByRole('tab', { name: /Suivi/ }).click();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/);
});

test('saisit les dates dans le format choisi dans les paramètres', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Umbrella', status: 'applied', deadline: '2026-03-07' });
  await page.goto('/parametres');
  await page.getByRole('tablist', { name: 'Format des dates' }).getByRole('tab', { name: 'JJ/MM/AAAA' }).click();

  await page.goto('/pipeline');
  await column(page, 'Postulée').getByText('Umbrella').click();
  const deadline = page.getByLabel('Date limite de candidature');
  await expect(deadline).toHaveValue('07/03/2026');
  await expect(page.getByLabel('Date de début')).toHaveAttribute('placeholder', 'JJ/MM/AAAA');
  await deadline.fill('15/04/2026');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Modifications enregistrées')).toBeVisible();
  expect((await (await request.get(`/api/applications/${id}`)).json()).data.deadline).toBe('2026-04-15');
});

test("n'écrase pas un statut changé ailleurs et protège les modifications non enregistrées", async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Soylent', status: 'applied' });
  await page.goto('/pipeline');
  await column(page, 'Postulée').getByText('Soylent').click();
  await expect(page).toHaveURL(new RegExp(`app=${id}`));

  const notes = page.getByPlaceholder(/Missions, stack technique/);
  await notes.fill('Équipe sympa');
  await page.getByRole('tab', { name: /Suivi/ }).click();
  await page.getByRole('radio', { name: 'Entretien' }).click();
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByText('Statut : Entretien')).toBeVisible();

  await page.getByRole('tab', { name: /Détails/ }).click();
  await expect(page.locator('#f-status')).toHaveValue('interview');
  await expect(notes).toHaveValue('Équipe sympa');

  await page.goBack();
  const dialog = page.getByRole('dialog', { name: 'Abandonner les modifications ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page).toHaveURL(new RegExp(`app=${id}`));

  await page.keyboard.press('Control+s');
  await expect(page.getByText('Modifications enregistrées')).toBeVisible();
  const saved = (await (await request.get(`/api/applications/${id}`)).json()).data;
  expect(saved).toMatchObject({ status: 'interview', notes: 'Équipe sympa' });
  expect(saved.events.filter((e: { type: string }) => e.type === 'status_change')).toHaveLength(1);
});

test("ouvre le lien de l'offre en un clic et marque une candidature comme refusée", async ({ page, request, context }) => {
  const id = await createApplication(request, { company: 'Vandelay', status: 'applied', url: 'https://jobs.example.com/offre-42' });
  await page.route('https://jobs.example.com/**', (route) => route.fulfill({ body: 'offre' }));
  await context.route('https://jobs.example.com/**', (route) => route.fulfill({ body: 'offre' }));

  await page.goto('/pipeline');
  await expect(column(page, 'Refusée')).toBeVisible();
  const card = column(page, 'Postulée');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    card.getByRole('link', { name: /Ouvrir l’offre sur jobs\.example\.com/ }).click(),
  ]);
  expect(popup.url()).toBe('https://jobs.example.com/offre-42');
  await popup.close();
  await expect(page).not.toHaveURL(/app=/);

  await page.goto('/candidatures');
  await expect(page.getByRole('row', { name: /Vandelay/ }).getByRole('link', { name: /Ouvrir l’offre/ })).toHaveAttribute('href', 'https://jobs.example.com/offre-42');

  await page.getByRole('row', { name: /Vandelay/ }).getByText('Vandelay').click();
  await page.getByRole('button', { name: 'Refusée' }).click();
  await expect.poll(() => statusOf(request, id)).toBe('rejected');
  await page.keyboard.press('Escape');
  await page.goto('/pipeline');
  await expect(column(page, 'Refusée').getByText('Vandelay')).toBeVisible();
});

test('affiche le mode de travail sur les cartes', async ({ page, request }) => {
  await createApplication(request, { company: 'Initrode', status: 'applied', location: 'Paris', workMode: 'hybrid', appliedAt: '2026-11-01' });

  await page.goto('/pipeline');
  const applied = column(page, 'Postulée');
  await expect(applied.getByText('Paris')).toBeVisible();
  await expect(applied.getByText('Hybride')).toBeVisible();
});

test('déplace une carte dans le pipeline par glisser-déposer', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Umbrella', status: 'applied' });
  await page.goto('/pipeline');
  const card = column(page, 'Postulée').getByText('Umbrella');
  await expect(card).toBeVisible();

  const ready = column(page, 'À postuler');
  await grab(page, card);
  await moveOver(page, ready);
  await page.mouse.up();
  await expect(ready.getByText('Umbrella')).toBeVisible();
  await expect.poll(() => statusOf(request, id)).toBe('to_apply');

  const target = column(page, 'Entretien');
  await expect(target).not.toBeInViewport();
  await grab(page, ready.getByText('Umbrella'));
  await page.mouse.move(1425, 400, { steps: 20 });
  await expect(target).toBeInViewport({ ratio: 0.9 });
  await page.mouse.move(850, 400, { steps: 10 });
  await moveOver(page, target);
  await page.mouse.up();
  await expect(target.getByText('Umbrella')).toBeVisible();
  await expect.poll(() => statusOf(request, id)).toBe('interview');
});

test('envoie une candidature depuis le tableau de bord', async ({ page, request }) => {
  const urgent = await createApplication(request, { company: 'Stark Industries', status: 'to_apply', interest: 5 });
  await createApplication(request, { company: 'Gekko', status: 'to_apply', interest: 2 });
  await createApplication(request, { company: 'Vandelay', status: 'to_sort' });

  await page.goto('/');
  const card = page.getByRole('region', { name: 'À envoyer' });
  await expect(card.getByRole('listitem')).toHaveCount(2);
  await expect(card.getByRole('listitem').first()).toContainText('Stark Industries');
  await card.getByRole('button', { name: 'Postulé' }).first().click();
  await expect(card.getByText('Stark Industries')).toHaveCount(0);
  await expect(card.getByText('Gekko')).toBeVisible();
  await expect.poll(() => statusOf(request, urgent)).toBe('applied');
  // La dernière offre fait disparaître la carte, pas la confirmation.
  await card.getByRole('button', { name: 'Postulé' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByText('Gekko : candidature envoyée')).toBeVisible();
});

test('garde visible une offre urgente quand « À faire » est plein', async ({ page, request }) => {
  const today = todayISO();
  for (let i = 1; i <= 6; i++) {
    await createApplication(request, { company: `Relance ${i}`, status: 'applied', appliedAt: addDays(today, -15 - i) });
  }
  await createApplication(request, { company: 'Gekko', status: 'to_apply', interest: 5 });
  await createApplication(request, { company: 'Vandelay', status: 'to_apply', interest: 1, deadline: addDays(today, 1) });

  await page.goto('/');
  const offers = page.getByRole('region', { name: 'À envoyer' }).getByRole('listitem');
  await expect(offers).toHaveCount(2);
  await expect(offers.first()).toContainText('Vandelay');
});

test('un double-clic sur « Postulé » n’envoie qu’une candidature', async ({ page, request }) => {
  const first = await createApplication(request, { company: 'Stark Industries', status: 'to_apply', interest: 5 });
  const second = await createApplication(request, { company: 'Gekko', status: 'to_apply', interest: 2 });

  await page.goto('/');
  const card = page.getByRole('region', { name: 'À envoyer' });
  // Le délai laisse la ligne suivante prendre la place de la première.
  await card.getByRole('button', { name: 'Postulé' }).first().dblclick({ delay: 100 });
  await expect(page.getByText('Stark Industries : candidature envoyée')).toBeVisible();
  await expect.poll(() => statusOf(request, first)).toBe('applied');
  await expect(card.getByText('Gekko')).toBeVisible();
  expect(await statusOf(request, second)).toBe('to_apply');
});

test('fait revenir une idée oubliée : la reporter, puis l’abandonner', async ({ page, request }) => {
  const day = 86_400_000;
  const postponed = await createApplication(request, { company: 'Initrode', status: 'idea', notes: 'Croisés au forum', nextAction: 'Appeler Camille' });
  const dropped = await createApplication(request, { company: 'Umbrella', status: 'idea' });
  const card = page.getByRole('region', { name: 'À envoyer' });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();
  await expect(card).toHaveCount(0);

  await page.clock.setFixedTime(Date.now() + 25 * day);
  await page.reload();
  await expect(card.getByText('Croisés au forum')).toBeVisible();
  await card.getByRole('button', { name: 'Dans un mois' }).click();
  await expect(page.getByText('Initrode : rappel le')).toBeVisible();
  await expect(card.getByText('Umbrella')).toBeVisible();
  await card.getByRole('button', { name: 'Abandonner' }).click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => statusOf(request, dropped)).toBe('withdrawn');
  expect(await statusOf(request, postponed)).toBe('idea');

  // Un mois plus tard, l'idée reportée est dans « À faire ».
  await page.clock.setFixedTime(Date.now() + 55 * day);
  await page.reload();
  await expect(page.getByText('Reprendre cette idée ? Appeler Camille')).toBeVisible();

  // Envoyée depuis une autre page : le rappel de l'idée ne la suit pas.
  const sent = await request.patch(`/api/applications/${postponed}`, { data: { status: 'applied' } });
  expect((await sent.json()).data).toMatchObject({ nextActionAt: null, nextAction: 'Appeler Camille' });
  await page.reload();
  await expect(page.getByRole('region', { name: 'Restées sans réponse' }).getByText('Initrode')).toBeVisible();
  await expect(page.getByText('Reprendre cette idée ?')).toHaveCount(0);
});

test('reprend une idée oubliée : elle passe dans les candidatures à envoyer', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Initrode', status: 'idea' });
  await page.clock.setFixedTime(Date.now() + 25 * 86_400_000);
  await page.goto('/');
  const card = page.getByRole('region', { name: 'À envoyer' });
  await card.getByRole('button', { name: 'À postuler' }).click();
  await expect(page.getByText('Initrode → À postuler')).toBeVisible();
  await expect(card.getByRole('listitem').getByText('Initrode')).toBeVisible();
  expect(await statusOf(request, id)).toBe('to_apply');
});

test('l’ancienne adresse de la page Idées ouvre le pipeline', async ({ page }) => {
  await page.goto('/idees');
  await expect(page).toHaveURL(/\/pipeline$/);
  await expect(page.getByRole('link', { name: 'Idées' })).toHaveCount(0);
});

test('retrouve une candidature avec la palette de commandes', async ({ page, request }) => {
  await createApplication(request, { company: 'Wayne Enterprises', position: 'Stage Sécurité' });
  await createApplication(request, { company: 'Cyberdyne', position: 'Stage IA' });
  await page.goto('/candidatures');
  await expect(page.getByRole('row', { name: /Cyberdyne/ })).toBeVisible();
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Rechercher' });
  await palette.getByRole('textbox', { name: 'Rechercher' }).fill('securite');
  await expect(page.getByRole('option', { name: /Wayne Enterprises/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Cyberdyne/ })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Wayne Enterprises' })).toBeVisible();
  await expect(page).toHaveURL(/app=/);
});

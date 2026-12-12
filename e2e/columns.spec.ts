import { expect, type Page } from '@playwright/test';
import { column, createApplication, resetData, statusOf, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

async function menu(page: Page, label: string, item: string): Promise<void> {
  await page.getByRole('button', { name: `Options de la colonne ${label}` }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

const labels = (page: Page) => page.getByRole('region').getByRole('heading', { level: 2 }).allTextContents();

test('ajoute, renomme, déplace et supprime une colonne sans perdre de candidature', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Umbrella', status: 'applied' });
  await page.goto('/pipeline');

  await menu(page, 'Postulée', 'Insérer une colonne à droite');
  await page.getByLabel('Nom').fill('Étude de cas');
  await page.getByRole('radio', { name: 'Orange' }).click();
  await page.getByRole('button', { name: 'Ajouter la colonne' }).click();
  await expect(column(page, 'Étude de cas')).toBeVisible();
  const order = await labels(page);
  expect(order.indexOf('Étude de cas')).toBe(order.indexOf('Postulée') + 1);

  await menu(page, 'Étude de cas', 'Modifier la colonne');
  await page.getByLabel('Nom').fill('Cas pratique');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await menu(page, 'Cas pratique', 'Déplacer à gauche');
  await expect.poll(async () => (await labels(page)).indexOf('Cas pratique')).toBe(order.indexOf('Postulée'));

  // La nouvelle colonne est utilisable partout, par exemple depuis la fiche.
  await column(page, 'Postulée').getByText('Umbrella').click();
  await page.locator('#f-status').selectOption({ label: 'Cas pratique' });
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Modifications enregistrées')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(column(page, 'Cas pratique').getByText('Umbrella')).toBeVisible();

  // Suppression : les candidatures vont par défaut dans une colonne de même signification.
  await menu(page, 'Cas pratique', 'Supprimer la colonne');
  await expect(page.getByLabel('Déplacer 1 candidature vers')).toHaveValue('applied');
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer la colonne' }).click();
  await expect(column(page, 'Postulée').getByText('Umbrella')).toBeVisible();
  await expect(column(page, 'Cas pratique')).toHaveCount(0);
  expect(await statusOf(request, id)).toBe('applied');
});

test('réorganise les colonnes en glissant leur en-tête', async ({ page, request }) => {
  await page.goto('/pipeline');
  await expect.poll(async () => (await labels(page)).slice(0, 3)).toEqual(['À trier', 'Idée', 'À postuler']);

  const header = column(page, 'Idée').getByRole('heading', { name: 'Idée' });
  const target = await column(page, 'Postulée').boundingBox();
  if (!target) throw new Error('Colonne introuvable');
  await header.hover();
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 20, { steps: 20 });
  await page.mouse.up();

  await expect.poll(async () => (await labels(page)).slice(0, 4)).toEqual(['À trier', 'À postuler', 'Postulée', 'Idée']);
  const saved = ((await (await request.get('/api/pipeline/columns')).json()).data as { id: string; position: number; archived: boolean }[])
    .filter((c) => !c.archived).sort((a, b) => a.position - b.position).map((c) => c.id);
  expect(saved.slice(0, 4)).toEqual(['to_sort', 'to_apply', 'applied', 'idea']);
});

test('propose les colonnes courantes absentes du pipeline et ajoute la nouvelle à droite', async ({ page }) => {
  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'Nouvelle colonne' }).click();
  await page.getByRole('button', { name: 'Offre reçue' }).click();
  await expect(page.getByLabel('Nom')).toHaveValue('Offre reçue');
  await page.getByRole('button', { name: 'Ajouter la colonne' }).click();
  await expect.poll(async () => (await labels(page)).at(-1)).toBe('Offre reçue');
});

test('refuse de supprimer la dernière colonne d’une étape indispensable', async ({ page }) => {
  await page.goto('/pipeline');
  await menu(page, 'Postulée', 'Supprimer la colonne');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(column(page, 'Postulée')).toBeVisible();
});

test('retient les colonnes réduites', async ({ page }) => {
  await page.goto('/pipeline');
  await menu(page, 'Idée', 'Réduire');
  await page.reload();
  await page.getByRole('button', { name: 'Déplier Idée' }).click();
  await expect(page.getByRole('button', { name: 'Ajouter dans Idée' })).toBeVisible();
});

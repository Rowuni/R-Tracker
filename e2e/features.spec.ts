import { expect } from '@playwright/test';
import { addDays, todayISO } from '../shared/dates';
import { createApplication, resetData, statusOf, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('le tri note une offre avec les chiffres du haut du clavier, même en AZERTY', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Acme', status: 'to_sort', interest: 1 });
  await page.goto('/tri');
  await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible();
  // Sur un clavier AZERTY, la touche « 4 » sans Maj donne « ' » : seule sa position (Digit4) dit le chiffre.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: "'", code: 'Digit4', bubbles: true })));
  await expect.poll(async () => ((await (await request.get(`/api/applications/${id}`)).json()) as { data: { interest: number } }).data.interest).toBe(4);
});

test('une candidature restée sans réponse se classe depuis le tableau de bord', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Hélio', status: 'applied', appliedAt: addDays(todayISO(), -40) });
  await page.goto('/');
  const card = page.getByRole('heading', { name: 'Restées sans réponse' }).locator('xpath=ancestor::*[contains(@class, "rounded")][1]');
  await expect(card.getByText('Hélio')).toBeVisible();
  await card.getByRole('button', { name: 'Sans réponse' }).click();
  await expect.poll(() => statusOf(request, id)).toBe('no_answer');
  await expect(page.getByRole('heading', { name: 'Restées sans réponse' })).toHaveCount(0);
});

test('la page Statistiques compare les sources', async ({ page, request }) => {
  for (const company of ['A', 'B', 'C']) await createApplication(request, { company, status: 'applied', source: 'LinkedIn' });
  await createApplication(request, { company: 'D', status: 'interview', source: 'LinkedIn' });
  await page.goto('/statistiques');
  await expect(page.getByRole('heading', { name: 'Statistiques', level: 1 })).toBeVisible();
  const row = page.getByRole('row', { name: /LinkedIn/ });
  await expect(row.getByRole('cell').first()).toHaveText('4');
  await expect(row).toContainText('25 %');
});

test('une nouvelle recherche repart de zéro, et l’ancienne, archivée, reste consultable', async ({ page, request }) => {
  await createApplication(request, { company: 'Ondine Eau', status: 'applied' });
  await page.goto('/candidatures');
  await expect(page.getByText('Ondine Eau')).toBeVisible();

  await page.getByRole('button', { name: /Recherche ouverte : Ma recherche/ }).click();
  await page.getByRole('menuitem', { name: 'Nouvelle recherche…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle recherche' });
  await dialog.getByLabel('Nom').fill('CDI 2027');
  await dialog.getByRole('switch').nth(1).click();
  await dialog.getByRole('button', { name: 'Créer et ouvrir' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Recherche ouverte : CDI 2027/ })).toBeVisible();
  await expect(page.getByText('Ondine Eau')).toHaveCount(0);

  await page.getByRole('button', { name: /Recherche ouverte : CDI 2027/ }).click();
  await page.getByRole('menuitem', { name: /Ma recherche/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Vous consultez « Ma recherche », une recherche archivée.' })).toBeVisible();
  await expect(page.getByText('Ondine Eau')).toBeVisible();
  await page.getByRole('button', { name: 'Rouvrir' }).click();
  await expect(page.getByText('une recherche archivée')).toHaveCount(0);
});

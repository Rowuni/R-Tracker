import { expect, type Page } from '@playwright/test';
import { createApplication, resetData, test } from './helpers';

/** Compté une seule fois : `toHaveCount` attendrait que le message disparaisse. */
const announcements = (page: Page) => page.getByText(/succès obtenu/i).count();
const nextReading = (page: Page) => page.waitForResponse((res) => res.url().endsWith('/api/progress') && res.ok());

test.beforeEach(async ({ request }) => resetData(request));

test('la progression s’active dans les paramètres, annonce un succès et se désactive', async ({ page, request }) => {
  for (let i = 1; i <= 9; i += 1) await createApplication(request, { company: `Entreprise ${i}`, status: 'applied' });
  const id = await createApplication(request, { company: 'Acme', status: 'to_apply' });
  const card = page.getByRole('region', { name: 'Progression' });
  const toggle = page.getByRole('switch', { name: 'Afficher mon niveau et mes succès sur le tableau de bord' });

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Cette semaine' })).toBeVisible();
  await expect(card).toHaveCount(0);

  await page.goto('/parametres');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  // Les candidatures d'avant l'activation comptent, sans être annoncées.
  await page.getByRole('link', { name: 'Tableau de bord' }).first().click();
  await expect(card.getByRole('heading', { name: 'Niveau 2' })).toBeVisible();
  await expect(card).toContainText('90 XP, encore 60 avant le niveau 3');
  await expect(card.getByRole('list', { name: 'Prochains succès' })).toContainText('9 sur 10');
  expect(await announcements(page)).toBe(0);

  // Le niveau est le premier bloc de la page.
  const top = async (name: string) => (await page.getByRole('region', { name, exact: true }).boundingBox())?.y ?? 0;
  expect(await top('Progression')).toBeLessThan(await top('Cette semaine'));

  await page.goto(`/candidatures?app=${id}`);
  await page.locator('#f-status').selectOption({ label: 'Postulée' });
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Succès obtenu : 10 candidatures')).toBeVisible();

  await page.goto('/');
  await card.getByRole('button', { name: 'Succès : 2 sur 16' }).click();
  const all = page.getByRole('dialog', { name: 'Succès' });
  await expect(all.getByRole('region', { name: 'Candidatures envoyées' })).toContainText('10 sur 25');
  // Les colonnes de départ n'en ont pas pour les propositions.
  await expect(all.getByRole('region', { name: 'Persévérance' })).toContainText('Ajoutez la colonne « Offre reçue » au pipeline');
  await expect(all.getByRole('region', { name: 'Gagner de l’XP' })).toContainText('200 XP');
  await page.keyboard.press('Escape');

  await page.goto('/parametres');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Cette semaine' })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test('une restauration n’annonce pas les succès de la sauvegarde', async ({ page, request }) => {
  await createApplication(request, { company: 'Acme', status: 'applied' });
  await request.put('/api/settings', { data: { progress: true } });
  const backup = await (await request.get('/api/backup')).json();
  await resetData(request);
  await request.put('/api/settings', { data: { progress: true } });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Niveau 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Paramètres' }).click();
  await page.locator('#sauvegardes').getByRole('button', { name: 'Dossier et export…' }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup.data)) });
  const reading = nextReading(page);
  await page.getByRole('button', { name: 'Remplacer mes données' }).click();
  await reading;
  await expect(page.getByText(/Restauration terminée/)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await announcements(page)).toBe(0);
});

test('réactiver la progression n’annonce pas les succès obtenus entre-temps', async ({ page, request }) => {
  await request.put('/api/settings', { data: { progress: true } });
  const toggle = page.getByRole('switch', { name: 'Afficher mon niveau et mes succès sur le tableau de bord' });
  const first = nextReading(page);
  await page.goto('/parametres');
  await first;
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await createApplication(request, { company: 'Acme', status: 'applied' });
  // Au-delà de cinq secondes, la valeur gardée est relue (staleTime, src/main.tsx).
  await page.waitForTimeout(5_500);
  const reading = nextReading(page);
  await toggle.click();
  await reading;
  await page.waitForTimeout(500);
  expect(await announcements(page)).toBe(0);
});

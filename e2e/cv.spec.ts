import { expect } from '@playwright/test';
import { column, makePdf } from '../test/cv-files';
import { resetData, setProfile, test } from './helpers';

const PDF = makePdf([[
  [40, 790, 'Camille Exemple'], [40, 774, 'Data analyst'],
  ...column(40, 740, ['Contact', 'camille@example.org', '06 00 00 00 00', '69003 Lyon', 'Compétences', 'Python, SQL, Power BI', 'Langues', 'Anglais, espagnol']),
  ...column(260, 740, ['Expériences', 'Stage data analyst, Verdanta, avril 2026', 'Tableaux de bord pour les équipes', 'Nettoyage des données', 'Formation', 'Master informatique, 2025 - 2027']),
]]);

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('un CV importé est relu, remplit le profil et se supprime', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await setProfile(request, { roles: ['Data engineer'], city: 'Paris' });

  await page.goto('/cv');
  await page.getByLabel('Choisir un CV').setInputFiles({ name: 'CV-camille.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(page.getByText('CV-camille.pdf')).toBeVisible();
  await expect(page.getByText('Mise en page en colonnes')).toBeVisible();
  await expect(page.getByText('« Data engineer » n’apparaît pas')).toBeVisible();
  await expect(page.getByTestId('cv-text').locator('mark', { hasText: 'Data analyst' })).toBeVisible();

  // Paris a été écrit par la personne : le remplacer demande de cocher.
  await expect(page.getByLabel('Votre ville')).not.toBeChecked();
  await expect(page.getByLabel('Langues de travail')).toBeChecked();
  // Le profil est vide lui aussi : le champ doit rester pendant la saisie.
  const background = page.getByRole('textbox', { name: 'Formation, expérience et compétences' });
  await background.fill('');
  await background.fill('Master informatique. Python, SQL, Power BI');
  await page.getByRole('button', { name: 'Mettre à jour mon profil' }).click();
  await expect(page.getByText('Profil mis à jour')).toBeVisible();
  const profile = async () => (await (await request.get('/api/profile')).json()).data as { roles: string[]; city: string; languages: string[]; background: string };
  expect(await profile()).toMatchObject({ roles: ['Data engineer', 'Data analyst'], city: 'Paris', languages: ['Anglais', 'Espagnol'] });
  expect((await profile()).background).toBe('Master informatique. Python, SQL, Power BI');
  await expect(background).toBeHidden();

  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(async () => (await profile()).roles).toEqual(['Data engineer']);

  await page.getByRole('button', { name: 'Lire le prompt' }).click();
  await expect(page.getByTestId('prompt-text')).toContainText('Tableaux de bord pour les équipes');
  await expect(page.getByTestId('prompt-text')).not.toContainText('camille@example.org');

  await page.reload();
  await expect(page.getByText('CV-camille.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText('Déposez votre CV ici')).toBeVisible();
  expect(errors).toEqual([]);
});

test('un CV scanné est refusé avec une explication, sans perdre le précédent', async ({ page, request }) => {
  await request.put('/api/cv', { data: { fileName: 'ancien.pdf', pages: 1, columns: false, text: 'Camille Exemple' } });
  await page.goto('/cv');
  await page.getByLabel('Choisir un CV').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: makePdf([[]]) });
  await expect(page.getByRole('alert')).toContainText('une image ou un scan');
  await expect(page.getByText('ancien.pdf')).toBeVisible();
});

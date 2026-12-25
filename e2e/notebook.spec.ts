import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { addDays, todayISO } from '../shared/dates';
import { createApplication, resetData, test } from './helpers';

const typed = (iso: string): string => iso.replaceAll('-', '/');

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('on m’appelle : trois lettres, la fiche, une note, et le rappel promis', async ({ page, request }) => {
  await createApplication(request, { company: 'Ondine Eau', position: 'Stage Data', status: 'applied', appliedAt: addDays(todayISO(), -3), salary: '1 400 €' });
  await createApplication(request, { company: 'Acme', status: 'applied', appliedAt: todayISO() });
  await page.goto('/candidatures');
  await expect(page.getByText('Ondine Eau')).toBeVisible();
  await page.keyboard.press('Control+Alt+r');
  await page.getByLabel('Qui appelle ?').fill('ond');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('1 400 €')).toBeVisible();
  await dialog.getByLabel('Notes de l’appel').fill('Rappelle lundi');

  // Fermer par erreur ne perd pas les notes.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Control+Alt+r');
  await expect(dialog.getByLabel('Notes de l’appel')).toHaveValue('Rappelle lundi');

  await dialog.getByLabel('Réponse promise pour le').fill(typed(todayISO()));
  await dialog.getByRole('button', { name: 'Enregistrer l’appel' }).click();
  await expect(page.getByText('Appel noté pour Ondine Eau')).toBeVisible();

  await page.goto('/');
  await expect(page.getByText('Réponse promise par l’entreprise')).toBeVisible();
});

test('carnet d’entretien : la saisie survit au changement d’onglet, et les questions resservent', async ({ page, request }) => {
  const first = await createApplication(request, { company: 'Iris Média', status: 'interview' });
  const second = await createApplication(request, { company: 'Grenat', status: 'interview' });
  await page.goto(`/candidatures?app=${first}`);
  await page.getByRole('tab', { name: /Carnet/ }).click();
  await page.getByRole('button', { name: 'Noter un entretien ou un appel' }).click();
  await page.getByLabel('Questions posées').fill('Pourquoi nous ?\nVos défauts ?');
  await page.getByRole('tab', { name: /Suivi/ }).click();
  await page.getByRole('tab', { name: /Carnet/ }).click();
  await expect(page.getByLabel('Questions posées')).toHaveValue('Pourquoi nous ?\nVos défauts ?');
  await page.getByLabel('Ressenti').selectOption('4');
  await page.getByRole('button', { name: 'Enregistrer la note' }).click();
  await expect(page.getByText('Ressenti : Bon')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Carnet (1)' })).toBeVisible();

  await page.goto(`/candidatures?app=${second}`);
  await page.getByRole('tab', { name: /Carnet/ }).click();
  await expect(page.getByRole('region', { name: 'Questions déjà posées ailleurs' }).getByText('Pourquoi nous ?')).toBeVisible();

  await page.goto('/preparation?vue=questions');
  await expect(page.getByText('Vos défauts ?')).toBeVisible();
});

test('après dix réponses, une candidature trop silencieuse se classe depuis sa fiche', async ({ page, request }) => {
  for (let i = 0; i < 10; i++) {
    const id = await createApplication(request, { company: `Réponse ${i}`, status: 'applied', appliedAt: addDays(todayISO(), -8) });
    expect((await request.patch(`/api/applications/${id}`, { data: { status: 'rejected' } })).ok()).toBeTruthy();
  }
  const silent = await createApplication(request, { company: 'Hélio', status: 'applied', appliedAt: addDays(todayISO(), -20) });
  await page.goto(`/candidatures?app=${silent}`);
  const note = page.getByRole('note', { name: 'Attente' });
  await expect(note).toContainText('9 de vos réponses sur 10 sont arrivées en 8 jours au plus. Celle-ci attend depuis 20 jours.');
  await note.getByRole('button', { name: 'Sans réponse' }).click();
  await expect(note).toHaveCount(0);
});

test('contacts : repris des candidatures, retrouvés sur la fiche, rappelés au tableau de bord', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Verdanta', status: 'applied', contactName: 'Hugo Ferrand' });
  await page.goto('/contacts');
  await page.getByRole('button', { name: /Reprendre ceux de mes candidatures/ }).click();
  await page.getByRole('button', { name: /Hugo Ferrand/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Fonction').fill('Recruteur');
  await dialog.getByLabel('E-mail').fill('pas une adresse');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('E-mail').fill('hugo@verdanta.example');
  await dialog.getByLabel('Prendre des nouvelles le').fill(typed(todayISO()));
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto(`/candidatures?app=${id}`);
  await expect(page.getByRole('region', { name: 'Vos contacts ici' }).getByText('Hugo Ferrand · Recruteur')).toBeVisible();

  await page.goto('/');
  const reminders = page.getByRole('heading', { name: 'Prendre des nouvelles' }).locator('..');
  await expect(reminders.getByText('Hugo Ferrand')).toBeVisible();
  await page.getByRole('button', { name: 'Fait', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prendre des nouvelles' })).toHaveCount(0);
});

test('une offre douteuse est signalée au tri, plus une fois envoyée', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Fluvio', status: 'to_sort', notes: 'Contactez-nous uniquement sur WhatsApp.' });
  await page.goto('/tri');
  await expect(page.getByRole('note', { name: 'À vérifier' })).toContainText('messagerie privée');
  expect((await request.patch(`/api/applications/${id}`, { data: { status: 'applied' } })).ok()).toBeTruthy();
  await page.goto(`/candidatures?app=${id}`);
  await expect(page.getByRole('heading', { name: 'Fluvio' })).toBeVisible();
  await expect(page.getByRole('note', { name: 'À vérifier' })).toHaveCount(0);
});

test('réponse toute prête : écrite une fois, copiée d’un clic', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/preparation');
  await page.getByRole('button', { name: 'Disponibilité' }).click();
  await page.getByLabel('Texte à copier').fill('Dès le 1er mars.');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: 'Copier' }).click();
  await expect(page.getByText('« Disponibilité » copié')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Dès le 1er mars.');
});

test('en pause, les relances se taisent ; elles reviennent à la reprise', async ({ page, request }) => {
  await createApplication(request, { company: 'Octave', status: 'applied', appliedAt: addDays(todayISO(), -16) });
  await page.goto('/');
  await expect(page.getByText('en retard de 6 j')).toBeVisible();
  await page.goto('/parametres');
  await page.getByRole('button', { name: '1 semaine' }).click();
  await expect(page.getByText(/En pause\. Reprise/)).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Rien à faire avant votre retour.')).toBeVisible();
  await expect(page.getByText('Objectif en pause').first()).toBeVisible();
  await page.getByRole('button', { name: 'Reprendre maintenant' }).click();
  await expect(page.getByText(/Pas de réponse depuis/)).toBeVisible();
});

test('le bilan se télécharge en image, sans aucun nom d’entreprise', async ({ page, request }) => {
  await createApplication(request, { company: 'Société Secrète', status: 'interview', appliedAt: todayISO() });
  await page.goto('/statistiques');
  await page.getByRole('button', { name: 'Bilan à partager' }).click();
  const image = page.getByRole('dialog').getByRole('img');
  await expect(image).toHaveAttribute('alt', /1 candidature envoyée, 1 entretien/);
  expect(decodeURIComponent((await image.getAttribute('src'))!)).not.toContain('Secrète');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger l’image' }).click();
  const file = await (await download).path();
  expect(readFileSync(file).subarray(1, 4).toString()).toBe('PNG');
});

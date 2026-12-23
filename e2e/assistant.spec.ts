import { expect } from '@playwright/test';
import { createApplication, resetData, setProfile, statusOf, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('le questionnaire est conservé et donne un prompt personnalisé', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await createApplication(request, { company: 'Déjà Vue', position: 'Stage Data' });
  await page.goto('/assistant');

  const next = page.getByRole('button', { name: 'Passer à la recherche' });
  await expect(next).toBeDisabled();
  await page.getByLabel('Métier recherché', { exact: true }).fill('Cartographe');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'CDI', exact: true }).click();
  const travelTime = page.getByLabel('Temps de trajet maximum');
  await expect(travelTime).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Vélo', exact: true })).toBeDisabled();
  await page.getByLabel('Votre ville', { exact: true }).fill('Lyon');
  await page.getByRole('button', { name: 'Vélo', exact: true }).click();
  await travelTime.selectOption('45');
  await page.getByRole('button', { name: 'Télétravail', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Importance : Télétravail' }).getByRole('radio', { name: 'Obligatoire' }).click();
  await page.getByLabel('Secteur d’activité', { exact: true }).fill('Énergie');
  await page.keyboard.press('Enter');
  await next.click();

  // Visible sans rien déplier : cette case décide de ce qui part vers l'IA.
  await expect(page.getByRole('checkbox', { name: /offres déjà suivies/ })).toBeChecked();
  await page.getByRole('button', { name: 'Lire ou régler le prompt' }).click();
  const prompt = page.getByTestId('prompt-text');
  await expect(prompt).toContainText('Métier recherché : Cartographe');
  await expect(prompt).toContainText('Contrat recherché : Stage ou CDI');
  await expect(prompt).toContainText('autour de Lyon, où j’habite, 45 min de trajet maximum par aller, déplacements : Vélo');
  await expect(prompt).toContainText(/Obligatoire[^]*Télétravail : Télétravail/);
  await expect(prompt).toContainText(/Souhaité[^]*Secteur d’activité : Énergie/);
  await expect(prompt).toContainText('Déjà Vue');
  await page.getByRole('checkbox', { name: /offres déjà suivies/ }).uncheck();
  await expect(prompt).not.toContainText('Déjà Vue');
  await page.getByRole('button', { name: 'Copier le prompt' }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')).toBe(await prompt.textContent());

  await page.goto('/assistant?vue=profil');
  await expect(page.getByRole('button', { name: 'Retirer Cartographe' })).toBeVisible();
  await expect(page.getByLabel('Votre ville', { exact: true })).toHaveValue('Lyon');
  await expect(page.getByRole('button', { name: 'Télétravail', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('une saisie est enregistrée même en quittant aussitôt la page', async ({ page, request }) => {
  await page.goto('/assistant?vue=profil');
  await page.getByLabel('Formation, expérience et compétences').fill('Licence de géographie');
  await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
  await expect.poll(async () => (await (await request.get('/api/profile')).json()).data.background).toBe('Licence de géographie');
});

test('l’IA choisie est retenue, et Gemini s’ouvre avec le prompt copié', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.route('https://gemini.google.com/**', (route) => route.fulfill({ body: 'Gemini' }));
  await setProfile(request, { roles: ['Data engineer'] });
  await page.goto('/assistant');
  await page.getByRole('button', { name: /^Gemini/ }).click();
  const popup = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Copier et ouvrir Gemini' }).click();
  await expect(await popup).toHaveURL('https://gemini.google.com/app');
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Métier recherché : Data engineer');

  await page.reload();
  await expect(page.getByRole('button', { name: /^Gemini/ })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/assistant?vue=prompts');
  await expect(page.getByRole('button', { name: 'Gemini', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('un prompt prêt à l’emploi se prépare pour une candidature', async ({ page, request }) => {
  await createApplication(request, { company: 'Acme', position: 'Data engineer' });
  await page.goto('/assistant');
  await page.getByRole('tab', { name: /^Prompts prêts/ }).click();
  await page.getByRole('button', { name: /^Préparer un entretien/ }).click();
  await expect(page.getByText('Choisissez d’abord la candidature concernée.')).toBeVisible();
  await page.getByLabel('Candidature concernée').selectOption({ label: 'Acme · Data engineer' });
  await page.getByRole('button', { name: 'Lire le prompt' }).click();
  await expect(page.getByTestId('prompt-text')).toContainText('Acme');
});

test('la réponse d’une IA collée telle quelle s’importe', async ({ page, request }) => {
  await page.goto('/import');
  await page.getByLabel('Texte à importer').fill(
    'Voici les offres trouvées :\n\n```json\n[{"Entreprise": "Solaris", "Poste": "Stage SIG", "Lien": "https://solaris.example/1", "Intérêt": 4}]\n```\nBonne chance !',
  );
  await page.getByRole('button', { name: 'Analyser le texte collé' }).click();
  await page.getByRole('button', { name: 'Importer 1' }).click();
  await page.getByRole('link', { name: 'Trier les offres' }).click();
  await expect(page.getByRole('heading', { name: 'Solaris' })).toBeVisible();
  const [app] = (await (await request.get('/api/applications')).json()).data as { status: string; interest: number }[];
  expect(app).toMatchObject({ status: 'to_sort', interest: 4 });
});

test('trie les offres au clavier et annule une décision', async ({ page, request }) => {
  const best = await createApplication(request, { company: 'Premier', status: 'to_sort', interest: 5 });
  const middle = await createApplication(request, { company: 'Deuxième', status: 'to_sort', interest: 4 });
  const last = await createApplication(request, { company: 'Troisième', status: 'to_sort', interest: 3 });
  await page.goto('/tri');
  const heading = (name: string) => page.getByRole('heading', { name, level: 2, exact: true });

  await expect(heading('Premier')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => statusOf(request, best)).toBe('to_apply');
  await expect(heading('Deuxième')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(heading('Troisième')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => statusOf(request, last)).toBe('withdrawn');

  await expect(page.getByRole('button', { name: /Annuler pour Troisième/ })).toBeVisible();
  await page.keyboard.press('z');
  await expect.poll(() => statusOf(request, last)).toBe('to_sort');
  await expect(heading('Troisième')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(heading('Deuxième')).toBeVisible();
  await page.getByRole('button', { name: 'Idée' }).click();
  await expect.poll(() => statusOf(request, middle)).toBe('idea');
  await expect(page.getByText('Tout est trié')).toBeVisible();
});

test('annuler un tri remet aussi la date de candidature', async ({ page, request }) => {
  for (const id of ['idea', 'to_apply']) {
    expect((await request.post(`/api/pipeline/columns/${id}/delete`, { data: { moveTo: 'to_sort' } })).ok()).toBeTruthy();
  }
  const id = await createApplication(request, { company: 'Solo' });
  const read = async () => (await (await request.get(`/api/applications/${id}`)).json()).data as { status: string; appliedAt: string | null };
  await page.goto('/tri');
  await page.getByRole('button', { name: 'Postulée' }).click();
  await expect.poll(async () => (await read()).appliedAt).not.toBeNull();
  await page.getByRole('button', { name: /Annuler pour Solo/ }).click();
  await expect.poll(read).toMatchObject({ status: 'to_sort', appliedAt: null });
});

test('le profil restauré ailleurs n’est pas écrasé par une version périmée', async ({ page, request }) => {
  await setProfile(request, { roles: ['Ancien métier'] });
  await page.goto('/assistant?vue=profil');
  await expect(page.getByRole('button', { name: 'Retirer Ancien métier' })).toBeVisible();
  await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
  await setProfile(request, { roles: ['Nouveau métier'] });
  await page.waitForTimeout(5_100); // au-delà, les données en cache sont relues
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Retirer Nouveau métier' })).toBeVisible();
  await page.getByLabel('Formation, expérience et compétences').fill('Licence');
  await expect.poll(async () => (await (await request.get('/api/profile')).json()).data).toMatchObject({ roles: ['Nouveau métier'], background: 'Licence' });
});

test('après une mise à jour, chaque badge « Nouveau » disparaît une fois l’onglet ouvert', async ({ page }) => {
  let pending = ['assistant', 'assistant:profil', 'assistant:recherche', 'assistant:prompts'];
  await page.route('**/api/news**', async (route) => {
    if (route.request().method() === 'POST') {
      const { ids } = route.request().postDataJSON() as { ids: string[] };
      pending = pending.filter((id) => !ids.includes(id));
    }
    await route.fulfill({ json: { success: true, data: pending } });
  });
  await page.goto('/');
  await page.getByRole('link', { name: 'Recherche IA (Nouveau)' }).click();
  await expect(page.getByRole('link', { name: 'Recherche IA', exact: true })).toBeVisible();

  const profile = page.getByRole('tab', { name: 'Mon profil' });
  const search = page.getByRole('tab', { name: 'Chercher des offres' });
  const prompts = page.getByRole('tab', { name: 'Prompts prêts à l’emploi' });
  for (const tab of [profile, search, prompts]) await expect(tab).toContainText('Nouveau');
  await expect(page.getByRole('tab', { name: 'Connecter une IA' })).not.toContainText('Nouveau');

  await prompts.click();
  await expect(prompts).not.toContainText('Nouveau');
  await expect(profile).not.toContainText('Nouveau');
  await expect(search).toContainText('Nouveau');

  await page.reload();
  await expect(search).toContainText('Nouveau');
  await expect(prompts).not.toContainText('Nouveau');
});

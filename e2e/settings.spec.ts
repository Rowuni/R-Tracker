import { expect } from '@playwright/test';
import { createApplication, resetData, test } from './helpers';

const CARDS = [
  'Suivi et objectifs', 'Mes recherches', 'Sauvegardes', 'Apparence', 'Notifications',
  'Extension de navigateur', 'Raccourcis clavier', 'Zone de danger',
];

test.beforeEach(async ({ request }) => resetData(request));

for (const { name, size } of [
  { name: 'fenêtre large', size: { width: 1440, height: 900 } },
  { name: 'fenêtre étroite', size: { width: 420, height: 800 } },
]) {
  test(`tous les réglages tiennent sur une page (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/parametres');
    for (const card of CARDS) {
      await expect(page.getByRole('heading', { name: card, exact: true, level: 2 })).toBeVisible();
    }
    // Rien ne déborde de la page en largeur.
    expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
  });
}

test('les objectifs et les délais s’enregistrent dès qu’on les choisit', async ({ page, request }) => {
  const settings = async () => (await (await request.get('/api/settings')).json()).data;
  // Une valeur absente de la liste reste affichée telle quelle.
  await request.put('/api/settings', { data: { weeklyTriageGoal: 17 } });
  await page.goto('/parametres');
  const goal = page.getByLabel('Objectif de candidatures envoyées');
  await expect(goal).toHaveValue('5');
  await expect(page.getByLabel('Objectif d’offres triées')).toHaveValue('17');

  await goal.selectOption('12');
  await page.getByLabel('Rappel de relance après').selectOption('15');
  await page.getByLabel('Classer une candidature sans réponse après').selectOption({ label: 'Jamais' });
  await expect.poll(settings).toMatchObject({ weeklyGoal: 12, followUpDays: 15, noAnswerWeeks: 0, weeklyTriageGoal: 17 });
  await page.reload();
  await expect(goal).toHaveValue('12');
});

test('les notifications se règlent, et se coupent d’un seul interrupteur', async ({ page }) => {
  // Coupées pendant les tests : l'état du système est simulé, et rien n'est enregistré.
  const notifications = { supported: true, enabled: true, hour: 9, beforeInterview: true };
  await page.route(/\/api\/system(\/notifications)?$/, async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') Object.assign(notifications, request.postDataJSON());
    const response = await page.request.get('/api/system', { headers: await request.allHeaders() });
    const body = (await response.json()) as { data: object };
    await route.fulfill({ json: { ...body, data: { ...body.data, notifications } } });
  });
  await page.goto('/parametres');
  const hour = page.getByLabel('Me rappeler chaque jour', { exact: false });
  const interview = page.getByRole('switch', { name: 'Me prévenir une heure avant chaque entretien' });
  await hour.selectOption('7');
  await expect.poll(() => notifications.hour).toBe(7);
  await interview.click();
  await expect(interview).toHaveAttribute('aria-checked', 'false');

  await page.getByRole('switch', { name: 'Activer les notifications' }).click();
  await expect(hour).toBeDisabled();
  await expect(interview).toBeDisabled();
  await expect(hour).toHaveValue('7');
});

test('les raccourcis et la zone de danger sont déroulés, et se replient', async ({ page }) => {
  await page.goto('/parametres');
  const erase = page.getByRole('button', { name: 'Tout supprimer' });
  await expect(page.getByText('Enregistrer la fiche ouverte')).toBeVisible();
  await expect(erase).toBeVisible();
  await page.getByRole('heading', { name: 'Zone de danger' }).click();
  await expect(erase).toBeHidden();
});

test('le menu des recherches mène à leur carte, même hors de l’écran', async ({ page, request }) => {
  await createApplication(request, { company: 'Acme', status: 'applied' });
  await page.setViewportSize({ width: 1440, height: 340 });
  await page.goto('/parametres');
  const heading = page.getByRole('heading', { name: 'Mes recherches', exact: true });
  for (let i = 0; i < 2; i += 1) {
    await page.locator('main').evaluate((main) => main.scrollTo({ top: main.scrollHeight }));
    await expect(heading).not.toBeInViewport();
    await page.locator('[data-tour="searches"] button').first().click();
    await page.getByRole('menuitem', { name: 'Gérer les recherches' }).click();
    await expect(heading).toBeInViewport();
  }
});

test('la marche à suivre de l’extension s’ouvre à la demande', async ({ page }) => {
  await page.goto('/parametres');
  await expect(page.locator('#extension').getByText('Gardez-le pour vous', { exact: false })).toBeVisible();
  const step = page.getByText('Activez le mode développeur', { exact: false });
  await expect(step).toBeHidden();
  await page.getByText('Comment installer l’extension').click();
  await expect(step).toBeVisible();
});

test('en thème sombre, les choix d’un menu déroulant restent lisibles', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/parametres');
  const colors = await page.locator('#suivi select option').first().evaluate((option) => {
    const { color, backgroundColor } = getComputedStyle(option);
    return { color, backgroundColor };
  });
  expect(colors).toEqual({ color: 'rgb(232, 234, 238)', backgroundColor: 'rgb(22, 25, 30)' });
});

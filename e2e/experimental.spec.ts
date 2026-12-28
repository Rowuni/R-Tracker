import { expect } from '@playwright/test';
import { resetData, test } from './helpers';

const ok = (data: unknown) => ({ json: { success: true, data } });

test.beforeEach(async ({ request }) => resetData(request));

test('sans application installée, les versions expérimentales n’apparaissent pas', async ({ page }) => {
  await page.goto('/parametres');
  await expect(page.getByRole('heading', { name: 'Raccourcis clavier' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Versions expérimentales' })).toHaveCount(0);
});

test('un code installe une version expérimentale, puis un bouton ramène à la version normale', async ({ page }) => {
  // L'exécutable et GitHub sont simulés.
  let version = '3.1.0';
  const restartAs = (next: string) => { setTimeout(() => (version = next), 1_000); return ok({ version: next }); };
  await page.route('**/api/system/experimental', (route) => route.fulfill(ok({ available: true, current: version, active: version.includes('-'), remembered: version.includes('-') })));
  await page.route('**/api/system/experimental/find', (route) => route.fulfill((route.request().postDataJSON() as { code: string }).code === 'raisin'
    ? ok({ version: '3.1.1-beta.5' })
    : { status: 404, json: { success: false, error: { message: 'Aucune version ne correspond à ce code.' } } }));
  await page.route('**/api/system/experimental/install', (route) => route.fulfill(restartAs('3.1.1-beta.5')));
  await page.route('**/api/system/experimental/leave', (route) => route.fulfill(restartAs('3.1.0')));
  await page.route('**/api/system', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: object };
    await route.fulfill({ response, json: { ...body, data: { ...body.data, version } } });
  });

  await page.goto('/parametres');
  const code = page.getByLabel('Code de test');
  await code.fill('faux');
  await code.press('Enter');
  await expect(page.getByText('Aucune version ne correspond à ce code.')).toBeVisible();
  await code.fill('raisin');
  await code.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Installer la version expérimentale 3.1.1-beta.5 ?' });
  if (process.env.EXPERIMENTAL_SHOT) await page.screenshot({ path: `${process.env.EXPERIMENTAL_SHOT}-1.png` });
  await dialog.getByRole('button', { name: 'Installer' }).click();
  await expect(page.getByText('R-Tracker 3.1.1-beta.5 est installé.')).toBeVisible({ timeout: 15_000 });

  await expect(page.getByText('Vous utilisez la version expérimentale 3.1.1-beta.5')).toBeVisible();
  if (process.env.EXPERIMENTAL_SHOT) {
    await code.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.EXPERIMENTAL_SHOT}-2.png` });
    await page.setViewportSize({ width: 420, height: 700 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await code.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.EXPERIMENTAL_SHOT}-3.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.getByRole('button', { name: 'Revenir à la version normale' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revenir' }).click();
  await expect(page.getByText('R-Tracker 3.1.0 est installé.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Vous utilisez la version expérimentale')).toHaveCount(0);
});

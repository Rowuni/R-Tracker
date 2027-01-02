import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { createApplication, resetData, test } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

const card = (page: Page) => page.locator('[data-tour-card]');
// La fiche ouverte masque la bulle aux lecteurs d'écran : ses boutons se cherchent par leur texte.
const button = (page: Page, name: string) => card(page).locator('button', { hasText: name });
const title = (page: Page) => card(page).getByRole('heading', { includeHidden: true });

async function startTour(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutoriel' }).click();
  await button(page, 'Commencer').click();
}

/** Avance sans rien faire, jusqu'à l'étape voulue. */
async function skipTo(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const current = await title(page).textContent();
    if (current === name) return;
    await card(page).locator('button', { hasText: /Suivant|Passer cette étape/ }).click();
    await expect(title(page)).not.toHaveText(current ?? '');
  }
  throw new Error(`Étape introuvable : ${name}`);
}

async function createInTour(page: Page, company: string): Promise<void> {
  await skipTo(page, 'Créez votre première candidature');
  await page.getByRole('button', { name: 'Nouvelle candidature' }).first().click();
  await page.locator('#f-company').fill(company);
  await expect(title(page)).toHaveText('Le reste de la fiche');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(title(page)).toHaveText('Ouvrez le pipeline');
}

async function companies(request: APIRequestContext): Promise<string[]> {
  const apps = (await (await request.get('/api/applications')).json()).data as { company: string }[];
  return apps.map((a) => a.company).sort();
}

/** Ce que montre l'application de bureau : sa barre de titre, sous les boutons du système. */
async function asDesktop(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'windowControlsOverlay', { value: Object.assign(new EventTarget(), { visible: true }) });
    document.addEventListener('DOMContentLoaded', () => {
      document.head.append(Object.assign(document.createElement('style'), { textContent: ':root { --titlebar: 36px; }' }));
    });
  });
}

test('propose de supprimer la candidature de la visite, sans toucher aux autres', async ({ page, request }) => {
  await startTour(page);
  await createInTour(page, 'Essai SA');
  // Arrivée d'ailleurs pendant la visite (extension, IA) : elle ne doit pas être proposée.
  await createApplication(request, { company: 'Offre voulue' });
  await button(page, 'Précédent').waitFor();
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect(card(page)).toContainText('Essai SA');
  await expect(card(page)).not.toContainText('Offre voulue');
  await button(page, 'La supprimer').click();
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => companies(request)).toEqual(['Offre voulue']);
});

test('garde la candidature si on le demande, ou avec Échap', async ({ page, request }) => {
  await startTour(page);
  await createInTour(page, 'Vraie SA');
  await skipTo(page, 'C’est à vous');
  await button(page, 'Terminer').click();
  await button(page, 'La garder').click();
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => companies(request)).toEqual(['Vraie SA']);

  await startTour(page);
  await createInTour(page, 'Autre SA');
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect(card(page)).toContainText('Garder cette candidature ?');
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => companies(request)).toEqual(['Autre SA', 'Vraie SA']);
});

test('quitte sans question quand rien n’a été créé', async ({ page }) => {
  await startTour(page);
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect(card(page)).toHaveCount(0);
});

test('fait ouvrir le suivi de la candidature, puis referme la fiche', async ({ page }) => {
  await startTour(page);
  await createInTour(page, 'Suivie SA');
  await skipTo(page, 'Votre candidature');
  await button(page, 'Suivant').click();

  await expect(title(page)).toHaveText('Ouvrez le suivi');
  const tab = page.getByRole('tab', { name: /^Suivi/ });
  await expect(tab).toBeVisible();
  expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await tab.click();
  await expect(title(page)).toHaveText('Gardez la trace de chaque échange');
  await expect(page.locator('[data-tour="history"]')).toBeVisible();
  await button(page, 'Suivant').click();
  await expect(title(page)).toHaveText('Des colonnes à votre image');
  await expect(page.locator('[data-tour="sheet"]')).toHaveCount(0);

  // En revenant en arrière, l'onglet se rouvre de lui-même.
  await button(page, 'Précédent').click();
  await expect(page.locator('[data-tour="history"]')).toBeVisible();
});

test('explique les barres d’importance du profil', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'L’importance de chaque critère');
  await expect(page).toHaveURL(/\/assistant\?vue=profil/);
  await expect(page.locator('[data-tour="importance"]')).toBeVisible();
  for (const level of ['Peu importe', 'Un plus', 'Souhaité', 'Important', 'Obligatoire']) await expect(card(page)).toContainText(level);
  // La bulle ne recouvre pas les barres qu'elle explique.
  await expect.poll(async () => {
    const [box, target] = await Promise.all([card(page).boundingBox(), page.locator('[data-tour="importance"]').boundingBox()]);
    return box!.x + box!.width <= target!.x || box!.x >= target!.x + target!.width || box!.y >= target!.y + target!.height || box!.y + box!.height <= target!.y;
  }).toBe(true);
});

test('dans l’application de bureau, laisse la barre de titre intacte et se place dessous', async ({ page }) => {
  await asDesktop(page);
  await startTour(page);
  // Les boutons du système sont dessinés par-dessus la page : un voile sous eux les ferait ressortir.
  await expect(page.locator('[data-tour-veil]')).toHaveCSS('clip-path', 'inset(36px 0px 0px)');

  await skipTo(page, 'Tout retrouver');
  const search = (await page.locator('header [data-tour="command"]').boundingBox())!;
  await expect.poll(async () => {
    const box = (await card(page).boundingBox())!;
    return { sous: box.y >= search.y + search.height, ecart: Math.round(Math.abs(box.x + box.width / 2 - (search.x + search.width / 2))) };
  }).toEqual({ sous: true, ecart: 0 });
  await expect(page.getByText('Vingt couleurs')).toHaveCount(0);
});

test('parle de cet ordinateur, pas d’un navigateur', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'Paramètres : apparence');
  await expect(card(page)).toContainText('cet ordinateur');
  await expect(card(page)).not.toContainText('navigateur');
});

test('reste en place quand l’offre triée quitte l’écran', async ({ page }) => {
  await startTour(page);
  await createInTour(page, 'Triée SA');
  await skipTo(page, 'Triez votre offre');
  await expect(page.getByRole('heading', { name: 'Triée SA' })).toBeVisible();
  await page.waitForTimeout(400); // Fin du déplacement de la bulle.
  const before = (await card(page).boundingBox())!;
  await page.keyboard.press('ArrowRight');
  await expect(card(page)).toContainText('Bravo !');
  await page.waitForTimeout(250);
  expect((await card(page).boundingBox())!.x).toBeCloseTo(before.x, 0);
  await expect(title(page)).toHaveText('Ouvrez les paramètres');
});

const centered = (page: Page) => async () => {
  const box = (await card(page).boundingBox())!;
  return Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2) < 2;
};

test('montre des exemples dès le tableau de bord, et les retire en partant', async ({ page, request }) => {
  await startTour(page);
  await expect(page.locator('[data-tour="dashboard"]')).toBeVisible();
  await expect(card(page)).toContainText('exemples fictifs');
  await expect(page.getByText('Données d’exemple.')).toHaveCount(0);
  expect((await companies(request)).length).toBeGreaterThan(10);
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect.poll(() => companies(request)).toEqual([]);
});

test('retire les exemples d’une visite interrompue', async ({ page, request }) => {
  await startTour(page);
  await expect(page.locator('[data-tour="dashboard"]')).toBeVisible();
  await page.reload();
  await expect.poll(() => companies(request)).toEqual([]);
});

test('reste au centre quand il n’y a rien à montrer', async ({ page }) => {
  await page.route('**/api/backup/sample/tour', (route) => route.abort());
  await startTour(page);
  await button(page, 'Suivant').click();
  await expect(title(page)).toHaveText('Le menu');
  await expect.poll(centered(page)).toBe(false);
  await button(page, 'Précédent').click();
  await expect.poll(centered(page)).toBe(true);
});

test('ne laisse cliquer que sur ce qu’il faut remplir', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'Créez votre première candidature');
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Pipeline' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: /Recherche/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Nouvelle candidature' }).first().click();
  await expect(title(page)).toHaveText('L’entreprise');
  // À côté du champ : la fiche ne se ferme pas, ni au clic, ni avec Échap.
  await page.mouse.click(20, 400);
  await page.locator('[data-tour="sheet"] [data-close]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-tour="sheet"]')).toBeVisible();
  await page.locator('#f-company').fill('Gardée SA');
  await expect(title(page)).toHaveText('Le reste de la fiche');
  await expect(page.locator('#f-status')).toBeDisabled();
});

test('garde la candidature dans « À trier » jusqu’au tri', async ({ page, request }) => {
  await startTour(page);
  await createInTour(page, 'Fixe SA');
  await skipTo(page, 'Votre candidature');
  const status = async () => {
    const apps = (await (await request.get('/api/applications')).json()).data as { company: string; status: string }[];
    return apps.find((a) => a.company === 'Fixe SA')!.status;
  };
  const drag = async () => {
    const app = page.locator('[data-tour="board"] [data-tour="card"]', { hasText: 'Fixe SA' });
    const from = (await app.boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 620, from.y + 40, { steps: 12 });
    await page.mouse.up();
  };
  await drag();
  await page.waitForTimeout(300);
  expect(await status()).toBe('to_sort');

  // Plus loin dans la visite, le tableau redevient libre, sauf pour cette carte.
  await skipTo(page, 'Des colonnes à votre image');
  await drag();
  await expect(page.getByText(/reste dans « À trier »/)).toBeVisible();
  expect(await status()).toBe('to_sort');
});

test('s’efface devant une fenêtre ouverte pendant la visite', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'Des colonnes à votre image');
  await page.getByRole('button', { name: 'Nouvelle colonne' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle colonne' });
  await expect(page.locator('[data-tour-veil]')).toHaveCSS('opacity', '0');
  await expect(card(page)).toBeHidden();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(card(page)).toBeVisible();

  await skipTo(page, 'Tout retrouver');
  await page.keyboard.press('Control+k');
  await expect(card(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeVisible();
});

/** La surbrillance, image par image, pendant qu'on change d'étape. */
async function framesDuring(page: Page, act: () => Promise<void>) {
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const frames: { left: number; top: number; width: number }[] = [];
    Object.assign(window, { frames_: frames });
    const record = () => {
      const hole = document.querySelector('[data-tour-veil] > div')?.getBoundingClientRect();
      if (hole) frames.push({ left: hole.left, top: hole.top, width: hole.width });
      if (frames.length < 60) requestAnimationFrame(record);
    };
    record();
  });
  await act();
  await page.waitForTimeout(1200);
  return page.evaluate(() => (window as unknown as { frames_: { left: number; top: number; width: number }[] }).frames_);
}

test('la surbrillance glisse d’une cible à l’autre, sans repartir du coin', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'Paramètres : apparence');
  for (const action of ['Suivant', 'Précédent']) {
    const frames = await framesDuring(page, () => button(page, action).click());
    expect(frames.length).toBeGreaterThan(10);
    // Toujours sur le contenu, à droite du menu : ni plein écran, ni coin supérieur gauche.
    expect(Math.min(...frames.map((f) => f.left))).toBeGreaterThan(100);
  }
});

test('en fenêtre réduite, le tableau de bord se montre depuis le haut', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 620 });
  await startTour(page);
  await expect(page.locator('[data-tour="dashboard"]')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeInViewport();
  expect(await page.locator('main').evaluate((main) => main.scrollTop)).toBe(0);
});

test('reste affichée quand on revient en arrière depuis n’importe quelle étape', async ({ page }) => {
  await startTour(page);
  await createInTour(page, 'Retour SA');
  await skipTo(page, 'C’est à vous');
  for (let i = 0; i < 40 && !(await card(page).textContent())!.includes('Étape 1 sur'); i += 1) {
    const current = await title(page).textContent();
    await button(page, 'Précédent').click();
    await expect(title(page)).not.toHaveText(current ?? '');
    await page.waitForTimeout(500);
    await expect(card(page), `en revenant sur « ${await title(page).textContent()} »`).toBeVisible();
  }
});

test('ne laisse pas changer de recherche pendant la visite', async ({ page, request }) => {
  await request.post('/api/searches', { data: { name: 'Autre recherche', copyProfile: false } });
  const { data } = await (await request.get('/api/searches')).json();
  const first = (data.searches as { id: string }[])[0].id;
  await request.post(`/api/searches/${first}/activate`);
  await startTour(page);
  const switcher = page.getByRole('button', { name: /Changer de recherche/ });

  await skipTo(page, 'Plusieurs recherches');
  await expect(switcher).toBeDisabled();
  await switcher.click({ force: true });
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(card(page)).toBeVisible();

  await skipTo(page, 'Tout retrouver');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('option', { name: 'Nouvelle candidature' })).toBeVisible();
  await expect(page.getByRole('option', { name: /recherche «|Nouvelle recherche/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect(switcher).toBeEnabled();
});

/** La part de noir posée sur la page (voile de la visite et fond de la fenêtre), la plus faible image par image. */
async function lightestFrame(page: Page, act: () => Promise<void>): Promise<number> {
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const state = { lightest: 1 };
    Object.assign(window, { dim_: state });
    const opacity = (selector: string) => {
      const element = document.querySelector(selector);
      return element ? Number(getComputedStyle(element).opacity) : 0;
    };
    let left = 40;
    const record = () => {
      const veil = 0.5 * opacity('[data-tour-veil]');
      const overlay = 0.45 * opacity('div.fixed.z-40.animate-fade-in');
      state.lightest = Math.min(state.lightest, 1 - (1 - veil) * (1 - overlay));
      if ((left -= 1) > 0) requestAnimationFrame(record);
    };
    record();
  });
  await act();
  await page.waitForTimeout(900);
  return page.evaluate(() => (window as unknown as { dim_: { lightest: number } }).dim_.lightest);
}

test('la page ne s’éclaircit pas quand la recherche s’ouvre ou se ferme', async ({ page }) => {
  await startTour(page);
  await skipTo(page, 'Tout retrouver');
  const palette = page.getByRole('dialog', { name: 'Rechercher' });

  expect(await lightestFrame(page, () => page.keyboard.press('Control+k'))).toBeGreaterThan(0.35);
  await expect(palette).toBeVisible();
  // Un clic à côté de la fenêtre la ferme.
  expect(await lightestFrame(page, () => page.mouse.click(20, 500))).toBeGreaterThan(0.35);
  await expect(palette).toHaveCount(0);
  await expect(card(page)).toBeVisible();
});

const statusOf = async (request: APIRequestContext, company: string) => {
  const apps = (await (await request.get('/api/applications')).json()).data as { company: string; status: string }[];
  return apps.find((a) => a.company === company)!.status;
};

const openPipeline = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Pipeline' }).click();
const boardCard = (page: Page, company: string) => page.locator('[data-tour="board"] [data-tour="card"]', { hasText: company });

test('laisse déplacer la candidature une fois triée', async ({ page, request }) => {
  await startTour(page);
  await createInTour(page, 'Triée SA');
  await skipTo(page, 'Triez votre offre');
  await expect(page.getByRole('heading', { name: 'Triée SA' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => statusOf(request, 'Triée SA')).not.toBe('to_sort');
  const sorted = await statusOf(request, 'Triée SA');
  await skipTo(page, 'Plusieurs recherches');
  await openPipeline(page);
  const from = (await boardCard(page, 'Triée SA').boundingBox())!;
  // La bulle de la visite glisse vers sa place, et peut couvrir la carte un instant.
  await boardCard(page, 'Triée SA').hover({ position: { x: 20, y: 20 } });
  await page.mouse.down();
  await page.mouse.move(from.x + 330, from.y + 40, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => statusOf(request, 'Triée SA')).not.toBe(sorted);
});

test('ne demande pas de cliquer à l’étape verrouillée du suivi', async ({ page }) => {
  await startTour(page);
  await createInTour(page, 'Suivi SA');
  await skipTo(page, 'Gardez la trace de chaque échange');
  await expect(card(page)).toContainText('après la visite');
});

test('ne laisse ni archiver ni supprimer la recherche ouverte pendant la visite', async ({ page, request }) => {
  await request.post('/api/searches', { data: { name: 'Recherche de côté', copyProfile: false } });
  const { data } = await (await request.get('/api/searches')).json();
  const open = (data.searches as { id: string; name: string }[]).find((s) => s.name === 'Ma recherche')!;
  await request.post(`/api/searches/${open.id}/activate`);
  await startTour(page);
  await skipTo(page, 'Paramètres : suivi et objectifs');
  await page.getByRole('button', { name: 'Actions pour « Ma recherche »' }).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('menuitem', { name: 'Supprimer…' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  // Le premier menu se ferme en fondu : ouvert trop tôt, le second se confondrait avec lui.
  await expect(page.getByRole('menu')).toHaveCount(0);
  // Les autres recherches ne changent pas celle qui est ouverte.
  await page.getByRole('button', { name: 'Actions pour « Recherche de côté »' }).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver' })).not.toHaveAttribute('aria-disabled', 'true');
});

test('fige aussi le statut dans la fiche existante, tant que l’offre n’est pas triée', async ({ page }) => {
  await startTour(page);
  await createInTour(page, 'Figée SA');
  // À cette étape, la visite ouvre elle-même la fiche, sur l'onglet Détails.
  await skipTo(page, 'Ouvrez le suivi');
  const sheet = page.locator('[data-tour="sheet"]');
  await expect(sheet.locator('#f-status')).toBeDisabled();
  await expect(sheet.locator('header button', { hasText: 'À trier' })).toBeDisabled();
  await expect(sheet.locator('header button', { hasText: 'Refusée' })).toBeDisabled();
});

test('propose toutes les candidatures créées pendant la visite', async ({ page, request }) => {
  await startTour(page);
  await createInTour(page, 'Premier SA');
  await skipTo(page, 'Tout retrouver');
  await page.getByRole('button', { name: 'Nouvelle candidature' }).first().click();
  await page.locator('#f-company').fill('Second SA');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect.poll(() => companies(request)).toContain('Second SA');
  await page.locator('[data-tour="sheet"] [data-close]').click();
  await page.getByRole('button', { name: 'Quitter la visite' }).click();
  await expect(card(page)).toContainText('Premier SA');
  await expect(card(page)).toContainText('Second SA');
  await button(page, 'Les supprimer').click();
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => companies(request)).toEqual([]);
});

test('le fond assombri garde la même teinte jusqu’à la dernière étape', async ({ page }) => {
  await startTour(page);
  const veil = page.locator('[data-tour-veil] > div');
  await skipTo(page, 'Tout retrouver');
  await expect(veil).toHaveCSS('box-shadow', /^rgba\(10, 12, 16, 0\.5\)/);
  await skipTo(page, 'C’est à vous');
  await expect(veil).toHaveCSS('background-color', 'rgba(10, 12, 16, 0.5)');
});

test('une mise à jour disponible n’empêche pas la visite de montrer « Paramètres »', async ({ page }) => {
  await page.route('**/api/system/updates', (route) => route.fulfill({ json: { success: true, data: {
    current: '2.1.0', enabled: true, checkedAt: null, available: true, failed: false, installable: false,
    latest: { version: '2.2.0', url: 'https://github.com/exemple/stage/releases/tag/v2.2.0', publishedAt: null },
  } } }));
  await startTour(page);
  await skipTo(page, 'Ouvrez les paramètres');
  await expect(card(page)).toContainText('Cliquez sur « Paramètres » dans le menu.');
  await expect(button(page, 'Ouvrir « Paramètres »')).toHaveCount(0);
  await page.getByRole('link', { name: 'Paramètres (Mise à jour disponible)' }).click();
  await expect(title(page)).toHaveText('Paramètres : suivi et objectifs');
});

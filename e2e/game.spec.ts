import { expect, type Page } from '@playwright/test';
import { createApplication, resetData, setProfile, statusOf, test } from './helpers';
import { skipDrawing } from './no-gpu';

test.beforeEach(async ({ page, request }, { tags }) => {
  await resetData(request);
  if (!tags.includes('@dessin')) await skipDrawing(page);
  // Une partie déjà commencée, en plein jour et sans bruit.
  await page.addInitScript(() => {
    if (!localStorage.getItem('r-tracker:game')) localStorage.setItem('r-tracker:game', JSON.stringify({ met: true, time: 'day', music: false, sound: false, shadows: false }));
  });
});

const ready = (page: Page) => page.locator('.game[data-ready]').waitFor({ timeout: 40_000 });

async function takeBus(page: Page, place: string): Promise<void> {
  await page.keyboard.press('KeyC');
  await page.getByRole('button', { name: `Prendre le bus vers ${place}` }).click();
}

/** Marche par petits pas : sur un ordinateur chargé, une touche tenue mènerait trop loin. */
async function walkTo(page: Page, key: string, action: string): Promise<void> {
  const button = page.getByRole('button', { name: action });
  await expect(async () => {
    if (!(await button.isVisible())) await page.keyboard.press(key, { delay: 120 });
    await expect(button).toBeVisible({ timeout: 150 });
  }).toPass({ timeout: 15_000, intervals: [0] });
}

test('dessine la ville, même sans carte graphique', { tag: '@dessin' }, async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/jeu');
  await ready(page);
  // Une image vide, ou d'une seule couleur, ne pèserait presque rien.
  await expect.poll(async () => (await page.locator('canvas.touch-none').screenshot({ timeout: 60_000 })).length, { timeout: 60_000 }).toBeGreaterThan(100_000);
});

test('de la page Jeu à une entreprise, au clavier, puis change de vue sans quitter la ville', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);

  await takeBus(page, 'Globex');
  // Le bus s'arrête devant la porte ; quelques pas en avant s'il le faut.
  await walkTo(page, 'KeyS', 'Entrer chez Globex');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', { name: 'Sortir' })).toBeVisible();

  // Marcher jusqu'à l'accueil et parler.
  await walkTo(page, 'KeyW', 'Parler à l’accueil');
  await page.keyboard.press('KeyE');
  await page.getByRole('button', { name: /Voir le dossier Stage Data/ }).click({ timeout: 10_000 });
  await expect(page.locator('[data-game-window]').getByRole('heading', { name: 'Stage Data' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('KeyV');
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('r-tracker:game')!) as { view: string }).view)).toBe('iso');
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Globex' })).toBeVisible();
});

test('gère une candidature dans le jeu : la fiche se ferme avant la fenêtre', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('KeyN');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByLabel(/^Entreprise/).fill('Initech');
  await sheet.getByRole('button', { name: /Créer|Ajouter|Enregistrer/ }).click();
  // Le formulaire montre déjà ce nom : on attend que la fiche l'ait remplacé.
  await expect(sheet.getByRole('heading', { name: 'Détail de la candidature' })).toBeVisible();
  await expect(sheet.getByRole('heading', { name: 'Initech' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('[data-game-window]')).toHaveCount(0);

  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Initech' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-game-window]')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quitter le jeu' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('les candidatures refusées et abandonnées quittent les bureaux : on les demande à l’accueil', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await createApplication(request, { company: 'Globex', position: 'Stage Réseau', status: 'withdrawn' });
  await createApplication(request, { company: 'Globex', position: 'Stage Son', status: 'rejected' });
  await page.goto('/jeu');
  await ready(page);
  await takeBus(page, 'Globex');
  await walkTo(page, 'KeyS', 'Entrer chez Globex');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', { name: 'Sortir' })).toBeVisible();
  await walkTo(page, 'KeyW', 'Parler à l’accueil');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', { name: 'Dossiers refusés (1)' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Dossiers abandonnés (1)' }).click();
  const files = page.locator('[data-game-window]');
  await expect(files.getByRole('heading', { name: 'Stage Réseau' })).toBeVisible();
  await expect(files.getByText('Stage Data')).toHaveCount(0);
});

test('la page des statistiques s’affiche sur le tableau de la mairie, sans arrêter le jeu', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data', status: 'applied' });
  await page.goto('/jeu');
  await ready(page);
  await takeBus(page, 'Mairie');
  await walkTo(page, 'KeyS', 'Entrer, Mairie');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', { name: 'Sortir' })).toBeVisible();
  // Le tableau est au fond à droite : on y va en diagonale.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await expect(page.getByRole('button', { name: 'Statistiques' })).toBeVisible({ timeout: 10_000 });
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
  const canvas = page.locator('canvas.touch-none');
  await expect(canvas).toBeVisible();
  // La page reçoit les clics à travers le décor.
  const tags = page.getByRole('button', { name: 'Étiquettes' });
  await tags.click({ timeout: 5000 });
  await expect(tags).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Mon renard' }).click();
  await expect(page.getByRole('heading', { name: /^Distance parcourue, [1-9]\d* m$/ })).toBeVisible();
  await expect(page.getByText('sur 1 en ville')).toBeVisible();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('button', { name: 'Statistiques' })).toBeVisible();
});

interface GameCanvas extends HTMLCanvasElement {
  engine: { events: { onAction: (action: object, spot: string) => void }; indoors: { enter: (place: object) => void }; goal: object | null };
}
const canvasOf = (page: Page) => page.locator('canvas.touch-none');
/** Ouvre un poste sans marcher jusqu'à lui. */
const act = (page: Page, action: object) => canvasOf(page).evaluate((canvas, a) => (canvas as GameCanvas).engine.events.onAction(a, 'test'), action);

test('abandonner une candidature depuis son bureau garde le dossier ouvert, puis libère le bureau', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  await canvasOf(page).evaluate((canvas) => (canvas as GameCanvas).engine.indoors.enter({ company: 'globex' }));
  await expect(page.getByRole('button', { name: 'Sortir' })).toBeVisible();
  await act(page, { type: 'application', company: 'globex', id });
  const file = page.locator('[data-game-window]');
  await file.getByLabel('Étape').selectOption({ label: 'Abandonnée' });
  await expect(file.getByText('Ce dossier vous attend à l’accueil, parmi les abandonnés')).toBeVisible();
  await expect(file.getByRole('heading', { name: 'Stage Data' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(file).toHaveCount(0);
  await expect.poll(() => canvasOf(page).evaluate((canvas) => (canvas as unknown as { engine: { room: { desks: Map<string, object> } } }).engine.room.desks.size)).toBe(0);
});

test('note une impression dans le dossier : elle est gardée même en fermant la page', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Globex', position: 'Stage Data', location: 'Télétravail', workMode: 'remote' });
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'application', company: 'globex', id });
  const file = page.locator('[data-game-window]');
  await expect(file.getByText('Télétravail', { exact: true })).toBeVisible();
  await expect(file.getByRole('list', { name: 'Avancement' }).locator('[aria-current=step]')).toHaveText('Idée');
  await file.getByRole('textbox', { name: 'Notes' }).fill('Demander la taille de l’équipe');
  await page.keyboard.press('Escape');
  await expect(file).toHaveCount(0);
  await expect.poll(async () => ((await (await request.get(`/api/applications/${id}`)).json()) as { data: { notes: string } }).data.notes).toBe('Demander la taille de l’équipe');
});

test('la borne du centre d’emploi part du profil, et filtre les sites sur un ou plusieurs types d’offres', async ({ page, request }) => {
  await setProfile(request, { roles: ['Comptable', 'Contrôleur de gestion'], city: 'Lyon', contracts: ['internship'], workModes: ['remote'] });
  await page.addInitScript(() => {
    window.open = (url) => {
      document.body.dataset.opened = String(url);
      return null;
    };
  });
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'panel', panel: 'browser' });
  await expect(page.getByLabel('Métier, compétence…')).toHaveValue('Comptable');
  await expect(page.getByLabel('Lieu')).toHaveValue('Lyon');
  await expect(page.getByRole('button', { name: 'Stage', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Contrôleur de gestion' }).click();
  await page.getByRole('button', { name: 'CDI', exact: true }).click();
  await page.getByRole('button', { name: 'HelloWork' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', /k=Contr%C3%B4leur%20de%20gestion&l=Lyon&c=Stage&c=CDI&t=Complet$/);
  await expect(page.getByRole('button', { name: /^France Travail/ })).toContainText('À chercher à part (Stage)');
  await page.getByRole('button', { name: /^Indeed/ }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', /l=Lyon&sc=0kf%3Aattr%285QWDV%7CVDTG7%252COR%29attr%28DSQF7%29%3B$/);
  await page.getByRole('button', { name: 'Stage', exact: true }).click();
  await page.getByRole('button', { name: 'Peu importe', exact: true }).click();
  await expect(page.getByRole('button', { name: /^APEC/ })).toHaveText('APEC');
  await page.getByRole('button', { name: 'France Travail' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', /motsCles=Contr%C3%B4leur%20de%20gestion%20CDI&lieux=69123&rayon=10$/);
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.getByLabel('Lieu').fill('');
  await page.getByRole('button', { name: 'LinkedIn' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', /keywords=Contr%C3%B4leur%20de%20gestion&geoId=105015875$/);
});

test('prend le bus à un abri, de la Grand-place à la plage', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'bus', stop: 'hall' });
  const menu = page.getByRole('region', { name: 'Prochain départ' });
  await expect(menu.getByRole('button', { name: /^Grand-place/ })).toBeDisabled();
  await expect(menu.getByRole('button', { name: /Île des Dossiers classés/ })).toBeDisabled();
  await menu.getByRole('button', { name: /^Plage/ }).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => canvasOf(page).evaluate((canvas) => {
    const { player } = (canvas as unknown as { engine: { player: { x: number; z: number } } }).engine;
    return Math.hypot(player.x + 62, player.z - 66) < 6;
  }), { timeout: 20_000 }).toBe(true);
});

test('règle la qualité de l’image et la vitesse de la caméra dans le menu Pause', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  const applied = () => canvasOf(page).evaluate((canvas) => {
    const { renderer, rig } = (canvas as unknown as { engine: { renderer: { getPixelRatio: () => number; shadowMap: { autoUpdate: boolean } }; rig: { turning: number } } }).engine;
    return { ratio: renderer.getPixelRatio() / Math.min(window.devicePixelRatio, 2), everyFrame: renderer.shadowMap.autoUpdate, turning: rig.turning };
  });
  await page.keyboard.press('Escape');
  await page.getByLabel('Qualité de l’image').selectOption({ label: 'Performance' });
  await page.getByLabel('Vitesse de la caméra').fill('60');
  await expect.poll(applied).toEqual({ ratio: 0.75, everyFrame: false, turning: 0.6 });
  await page.getByLabel('Qualité de l’image').selectOption({ label: 'Qualité' });
  await expect.poll(applied).toEqual({ ratio: 1, everyFrame: true, turning: 0.6 });
  await page.reload();
  await ready(page);
  await expect.poll(applied).toEqual({ ratio: 1, everyFrame: true, turning: 0.6 });
});

test('change de saison depuis la console, et la ville suit', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  const season = () => canvasOf(page).evaluate((canvas) => {
    interface SeasonalTown { icy: (x: number, y: number, z: number) => boolean; site: { terrain: { season: string; height: (x: number, z: number) => number } } }
    // La ville se reconstruit : pendant ce temps, il n'y a pas encore de jeu.
    const town = (canvas as unknown as { engine?: { town?: SeasonalTown } }).engine?.town;
    if (!town) return null;
    // Au bord de l'étang, loin de la source chaude.
    return { name: town.site.terrain.season, icy: town.icy(-66, town.site.terrain.height(-66, 46), 46) };
  });
  await page.keyboard.press('Backquote');
  const line = page.getByRole('textbox', { name: 'Commande' });
  for (const [typed, expected] of [['été', { name: 'summer', icy: false }], ['hiver', { name: 'winter', icy: true }]] as const) {
    await line.fill(`saison ${typed}`);
    await line.press('Enter');
    await expect.poll(season, { timeout: 40_000 }).toEqual(expected);
    await ready(page);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByLabel('Saison de la ville').selectOption({ label: 'Automne' });
  await expect.poll(season, { timeout: 40_000 }).toEqual({ name: 'autumn', icy: false });
});

test('visite l’île d’essai depuis la console, puis retrouve ses données', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('Backquote');
  const line = page.getByRole('textbox', { name: 'Commande' });
  await line.fill('base ile');
  await line.press('Enter');
  await expect(page.getByText('Base d’essai ile')).toBeVisible({ timeout: 40_000 });
  await ready(page);
  const visit = () => canvasOf(page).evaluate((canvas) => {
    const { companies, layout } = (canvas as unknown as { engine: { companies: { name: string }[]; layout: { lab: { lots: object[] } | null } } }).engine;
    return { companies: companies.length, lots: layout.lab?.lots.length ?? 0 };
  });
  const { companies, lots } = await visit();
  expect(companies).toBeGreaterThan(80);
  expect(lots).toBeGreaterThan(companies);
  await page.getByRole('button', { name: 'Revenir à mes données' }).click();
  await expect(page.getByText('Base d’essai ile')).toHaveCount(0, { timeout: 40_000 });
  await ready(page);
  await expect.poll(visit).toEqual({ companies: 1, lots: 0 });
});

test('suit un objectif, puis arrête de le suivre', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data', status: 'to_apply' });
  await page.goto('/jeu');
  await ready(page);
  const quest = page.getByRole('button', { name: 'Postuler chez Globex' });
  const goal = () => canvasOf(page).evaluate((canvas) => (canvas as GameCanvas).engine.goal !== null);
  await quest.click();
  await expect(quest).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(goal).toBe(true);
  await page.reload();
  await ready(page);
  await expect(quest).toHaveAttribute('aria-pressed', 'true');
  await quest.click();
  await expect(quest).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(goal).toBe(false);
});

test('la recherche par IA s’ouvre dans la ville, avec le profil et le prompt', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'panel', panel: 'assistant' });
  await expect(page.getByRole('heading', { name: 'Recherche IA' })).toBeVisible();
  await page.getByLabel('Métier recherché', { exact: true }).fill('Cartographe');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'CDI', exact: true }).click();
  await page.getByRole('button', { name: 'Passer à la recherche' }).click();
  await page.getByRole('button', { name: 'Lire ou régler le prompt' }).click();
  await expect(page.getByTestId('prompt-text')).toContainText('Métier recherché : Cartographe');
  await expect(canvasOf(page)).toBeVisible();
});

test('envoie une candidature prête depuis le centre d’emploi', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data', status: 'to_apply' });
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'panel', panel: 'ready' });
  const board = page.locator('[data-game-window]');
  await expect(board.getByText('Globex · Stage Data')).toBeVisible();
  await board.getByRole('button', { name: 'C’est envoyé !' }).click();
  await expect(board.getByText('Rien à envoyer pour l’instant.')).toBeVisible();
});

test('crée le relevé France Travail en parlant à la conseillère', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data', status: 'applied' });
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'talk', npc: 'center' });
  await page.getByRole('button', { name: 'Préparer mon relevé France Travail' }).click({ timeout: 10_000 });
  const board = page.locator('[data-game-window]');
  await expect(board.getByRole('tab', { name: 'Exporter' })).toHaveAttribute('aria-selected', 'true');
  if (process.env.GAME_SHOT) await page.screenshot({ path: process.env.GAME_SHOT });
  const download = page.waitForEvent('download');
  await board.getByRole('button', { name: 'Télécharger le PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await expect(canvasOf(page)).toBeVisible();
});

test('agrandit le plan et garde sa taille', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  const map = page.getByRole('button', { name: 'Plan de la ville' });
  const before = (await map.boundingBox())!.width;
  await page.getByRole('button', { name: 'Agrandir le plan' }).click();
  await expect.poll(async () => (await map.boundingBox())!.width).toBeGreaterThan(before);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await map.boundingBox())!.width).toBeGreaterThan(before);
});

test('prévient avant de redémarrer pour changer de langue, et ne propose pas la visite guidée', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'panel', panel: 'dashboard' });
  await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tutoriel|Visite guidée/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await act(page, { type: 'panel', panel: 'settings' });
  await page.getByRole('tab', { name: 'English' }).click();
  const warning = page.getByRole('dialog', { name: 'Redémarrer le jeu ?' });
  await warning.getByRole('button', { name: 'Annuler' }).click();
  await expect(warning).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Paramètres', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'English' }).click();
  await warning.getByRole('button', { name: 'Redémarrer' }).click();
  // La page se recharge : le jeu se prépare de nouveau avant de s'afficher.
  await expect(page.getByRole('button', { name: 'Goals' })).toBeVisible({ timeout: 40_000 });
});

test('charge une base d’essai depuis la console, puis revient aux vraies données', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  const command = page.getByRole('textbox', { name: 'Commande' });
  await page.keyboard.press('Backquote');
  await command.fill('fps');
  await command.press('Enter');
  await expect(page.getByText(/^\d+ FPS$/)).toBeVisible();
  await command.fill('base noms');
  await command.press('Enter');
  const back = page.getByRole('button', { name: 'Revenir à mes données' });
  await expect(back).toBeVisible({ timeout: 40_000 });
  await ready(page);
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Globex' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await back.click();
  await expect(back).toHaveCount(0);
  await ready(page);
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Globex' })).toBeVisible();
});

test('change une touche et la garde après un rechargement', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Changer la touche de l’action Plan/ }).click();
  await page.keyboard.press('KeyP');
  await expect(page.getByRole('button', { name: 'Changer la touche de l’action Plan (P)' })).toBeVisible();
  await page.reload();
  await ready(page);
  await page.keyboard.press('KeyP');
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Mairie' })).toBeVisible();
});

test('la première partie commence par une visite, que la console peut relancer', async ({ page }) => {
  await page.addInitScript(() => {
    const save = JSON.parse(localStorage.getItem('r-tracker:game')!) as Record<string, unknown>;
    if (!sessionStorage.getItem('nouvelle')) localStorage.setItem('r-tracker:game', JSON.stringify({ ...save, met: false }));
    sessionStorage.setItem('nouvelle', 'non');
  });
  await page.goto('/jeu');
  await ready(page);
  const start = page.getByRole('button', { name: 'Commencer la visite' });
  await expect(async () => {
    if (!(await start.isVisible())) await page.getByRole('button', { name: 'Suite' }).click({ timeout: 1000 });
    await expect(start).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  await start.click();
  const tour = page.getByRole('region', { name: 'Visite de la ville' });
  await expect(tour.getByRole('heading')).toContainText('Marcher');
  await expect(async () => {
    await page.keyboard.press('KeyW', { delay: 400 });
    await expect(tour.getByRole('heading')).toContainText('Regarder autour de vous', { timeout: 200 });
  }).toPass({ timeout: 20_000, intervals: [0] });
  await tour.getByRole('button', { name: 'Passer la visite' }).click();
  await expect(tour).toHaveCount(0);

  await page.keyboard.press('Backquote');
  const command = page.getByRole('textbox', { name: 'Commande' });
  await command.fill('recommencer');
  await command.press('Enter');
  await expect(page.getByText(/Pour confirmer.*recommencer oui/)).toBeVisible();
  await command.fill('recommencer oui');
  await command.press('Enter');
  await expect(page.getByText('Bienvenue à R-Tracker City')).toBeVisible({ timeout: 40_000 });
});

test('prend le volant d’une voiture, puis en descend', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('Backquote');
  const command = page.getByRole('textbox', { name: 'Commande' });
  await command.fill('voiture camaro');
  await command.press('Enter');
  await expect(page.getByText('Elle est garée devant vous.')).toBeVisible();
  await page.keyboard.press('Escape');
  await walkTo(page, 'KeyW', 'Prendre le volant');
  await page.keyboard.press('KeyE');
  await expect(page.getByText('km/h')).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByText('km/h')).toHaveCount(0);
});

test('enfourche un vélo, le range au garage et l’y retrouve à la visite suivante', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('Backquote');
  const command = page.getByRole('textbox', { name: 'Commande' });
  await command.fill('voiture vélo');
  await command.press('Enter');
  await page.keyboard.press('Escape');
  await walkTo(page, 'KeyW', 'Enfourcher le vélo');
  await page.keyboard.press('KeyE');
  await expect(page.getByText('km/h')).toBeVisible();

  const goToGarage = () => canvasOf(page).evaluate((canvas) => {
    const { engine } = canvas as unknown as { engine: { player: { x: number; z: number }; town: { spots: { id: string; x: number; z: number }[] } } };
    const { x, z } = engine.town.spots.find(({ id }) => id === 'garage')!;
    Object.assign(engine.player, { x, z });
  });
  await goToGarage();
  await expect(page.getByText('Ranger au garage')).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByText('km/h')).toHaveCount(0);
  await expect(page.getByText('Sortir du garage')).toBeVisible();

  await page.reload();
  await ready(page);
  await goToGarage();
  await expect(page.getByText('Sortir du garage')).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByText('km/h')).toBeVisible();
});

test('agrandit le plan à la molette et n’y montre qu’une colonne', async ({ page, request }) => {
  await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('KeyC');
  const out = page.getByRole('button', { name: 'Éloigner', exact: true });
  await expect(out).toBeDisabled();
  const map = (await page.locator('[data-game-window] canvas').boundingBox())!;
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  await page.mouse.wheel(0, -400);
  await expect(out).toBeEnabled();
  await page.getByRole('group', { name: 'Colonnes de votre pipeline' }).getByRole('button').first().click();
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Globex' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prendre le bus vers Mairie' })).toHaveCount(0);
});

test('une série de dix questions au café rapporte de l’XP', async ({ page }) => {
  await page.goto('/jeu');
  await ready(page);
  await takeBus(page, 'Café des Entretiens');
  await walkTo(page, 'KeyS', 'Entrer, Café des Entretiens');
  await page.keyboard.press('KeyE');
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas.touch-none') as HTMLCanvasElement & { engine: { events: { onAction: (action: object, spot: string) => void } } };
    canvas.engine.events.onAction({ type: 'panel', panel: 'training' }, 'cafe');
  });
  const panel = page.locator('[data-game-window]');
  const asked = new Set<string>();
  for (let i = 0; i < 10; i++) {
    await expect(panel.getByText(`Question ${i + 1} sur 10`)).toBeVisible();
    asked.add(await panel.locator('p.text-2xl').innerText());
    await panel.getByRole('button', { name: 'J’ai répondu' }).click();
    await panel.getByRole('button', { name: i === 9 ? 'Terminer la série' : 'Question suivante' }).click();
  }
  expect(asked.size).toBe(10);
  await expect(panel.getByText('Dix questions, dix réponses !')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('r-tracker:game')!) as { trained: number }).trained)).toBe(1);
});

test('la casquette à hélice s’achète au marché, puis fait voler et se poser', async ({ page }) => {
  await page.addInitScript(() => {
    const save = JSON.parse(localStorage.getItem('r-tracker:game')!) as Record<string, unknown>;
    if (!save.grapes) localStorage.setItem('r-tracker:game', JSON.stringify({ ...save, plan: 4, grapes: { day: '', found: [], total: 30 } }));
  });
  await page.goto('/jeu');
  await ready(page);
  await act(page, { type: 'panel', panel: 'shop' });
  await page.getByRole('button', { name: /^Acheter Casquette à hélice/ }).click();
  await expect(page.getByText('Dehors, appuyez deux fois sur Espace pour vous envoler.').first()).toBeVisible();
  await page.keyboard.press('Escape');

  const height = () => canvasOf(page).evaluate((canvas) => (canvas as unknown as { engine: { player: { y: number } } }).engine.player.y);
  // Un saut, même en gardant la touche, ne fait plus décoller.
  await page.keyboard.down('Space');
  await page.waitForTimeout(1200);
  await page.keyboard.up('Space');
  await expect(page.getByText('Se poser')).toHaveCount(0);
  await page.keyboard.press('Space');
  await page.keyboard.down('Space');
  await expect.poll(height, { timeout: 15_000 }).toBeGreaterThan(5);
  await page.keyboard.up('Space');
  await expect(page.getByText('Se poser')).toBeVisible();
  // Sans toucher à rien, on reste en l'air.
  await page.waitForTimeout(600);
  expect(await height()).toBeGreaterThan(5);
  await page.keyboard.down('KeyF');
  await expect(page.getByText('Se poser')).toHaveCount(0, { timeout: 15_000 });
  await page.keyboard.up('KeyF');
  expect(await height()).toBeLessThan(1);
});

test('l’autre île ouvre à la première candidature abandonnée', async ({ page, request }) => {
  const id = await createApplication(request, { company: 'Globex', position: 'Stage Data' });
  await page.goto('/jeu');
  await ready(page);
  await page.keyboard.press('KeyC');
  const island = page.getByRole('button', { name: 'Prendre le bus vers Île des Dossiers classés' });
  await expect(page.getByText('Ouvre à la première candidature refusée ou abandonnée')).toBeVisible();
  await expect(island).toHaveCount(0);
  await page.keyboard.press('Escape');
  await act(page, { type: 'application', company: 'globex', id });
  await page.locator('[data-game-window]').getByLabel('Étape').selectOption({ label: 'Abandonnée' });
  await expect(page.getByText('Le pont vers l’autre île est ouvert')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyC');
  await expect(island).toBeVisible();
});

test('affiche les boutons de la manette dès que l’on s’en sert, puis revient au clavier', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { id: 'DualSense Wireless Controller (Vendor: 054c)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad] as unknown as (Gamepad | null)[];
  });
  await page.goto('/jeu');
  await ready(page);
  const press = async (button: number) => {
    const set = (pressed: boolean) => page.evaluate(([i, on]) => { (window as unknown as { pad: { buttons: { pressed: boolean }[] } }).pad.buttons[i as number].pressed = on as boolean; }, [button, pressed] as const);
    await set(true);
    await page.waitForTimeout(250);
    await set(false);
  };
  await expect(page.getByTitle('Menu (Échap)')).toBeVisible();
  await press(9);
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible();
  await expect(page.getByTitle('Fermer (○)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manette' })).toHaveAttribute('aria-pressed', 'true');
  await press(1);
  await expect(page.getByRole('heading', { name: 'Pause' })).toHaveCount(0);
  await expect(page.getByTitle('Menu (Options)')).toBeVisible();
  await page.keyboard.press('KeyA');
  await expect(page.getByTitle('Menu (Échap)')).toBeVisible();
});

test('trouve une offre à trier en ville, la garde, puis en écarte une autre', async ({ page, request }) => {
  const first = await createApplication(request, { company: 'Globex', position: 'Stage Data', status: 'to_sort', interest: 5 });
  const second = await createApplication(request, { company: 'Initech', position: 'Stage Réseau', status: 'to_sort', interest: 3 });
  await page.goto('/jeu');
  await ready(page);
  await expect(page.getByText('Des offres se cachent en ville')).toBeVisible();
  const goTo = (id: string) => canvasOf(page).evaluate((canvas, spot) => {
    const { engine } = canvas as unknown as { engine: { player: { x: number; z: number }; town: { spots: { id: string; x: number; z: number }[] } } };
    const found = engine.town.spots.find((s) => s.id === `offer-${spot}`);
    if (!found) throw new Error('offre introuvable en ville');
    Object.assign(engine.player, { x: found.x, z: found.z + 1.2 });
  }, id);
  const read = page.getByRole('button', { name: /Lire l’affiche|Dérouler le papier|Ouvrir la bouteille/ });

  await goTo(first);
  await expect(read).toBeVisible();
  await page.keyboard.press('KeyE');
  const panel = page.locator('[data-game-window]');
  await expect(panel.getByRole('heading', { name: 'Stage Data' })).toBeVisible();
  await panel.getByRole('button', { name: 'Je la garde' }).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(() => statusOf(request, first)).toBe('to_apply');

  // Il n'en reste qu'une : elle se cache à son tour.
  await goTo(second);
  await expect(read).toBeVisible();
  await page.keyboard.press('KeyE');
  await panel.getByRole('button', { name: 'Plus tard' }).click();
  await expect(panel).toHaveCount(0);
  expect(await statusOf(request, second)).toBe('to_sort');
  await expect(read).toBeVisible();
  await page.keyboard.press('KeyE');
  await panel.getByRole('button', { name: 'Pas pour moi' }).click();
  await expect.poll(() => statusOf(request, second)).toBe('withdrawn');
  // Le message de la première offre est peut-être encore là, derrière.
  const undo = page.getByRole('listitem').filter({ hasText: 'Initech' }).getByRole('button', { name: 'Revenir en arrière' });
  await undo.click();
  await expect.poll(() => statusOf(request, second)).toBe('to_sort');
});

test('choisit ce que cherche le flair, et le vent change les offres de cachette', async ({ page, request }) => {
  for (let i = 0; i < 14; i++) await createApplication(request, { company: `Globex ${i}`, position: 'Stage Data', status: 'to_sort' });
  await page.goto('/jeu');
  await ready(page);
  await expect(page.getByRole('button', { name: 'Flair, Tout' })).toBeVisible();
  await page.keyboard.press('KeyG');
  await expect(page.getByRole('button', { name: 'Flair, Offres' })).toBeVisible();

  interface Wind { scenery: { time: number }; indoors: { enter: (place: object) => void; leave: () => void }; inside: boolean; town: { crew: { offers: { list: { id: string }[] } } } }
  const engine = <T>(run: (game: Wind) => T) => canvasOf(page).evaluate((canvas, code) => (new Function('game', `return (${code})(game)`) as (game: unknown) => T)((canvas as unknown as { engine: unknown }).engine), run.toString());
  const before = await engine((game) => game.town.crew.offers.list.map(({ id }) => id));
  await engine((game) => { game.scenery.time += 700; game.indoors.enter({ service: 'post' }); });
  await expect.poll(() => engine((game) => game.inside)).toBe(true);
  await page.waitForTimeout(600);
  await engine((game) => game.indoors.leave());
  await expect(page.getByText('Le vent a tourné')).toBeVisible();
  const after = await engine((game) => game.town.crew.offers.list.map(({ id }) => id));
  expect(after).toHaveLength(before.length);
  expect(after.filter((id) => before.includes(id))).toEqual([]);

  // Le choix reste d'une partie à l'autre.
  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: 'Flair, Offres' }).click();
  await page.getByRole('button', { name: 'Flair, Raisins' }).click();
  await expect(page.getByRole('button', { name: 'Flair, Canetons' })).toBeVisible();

  // Tenir la touche ouvre la roue ; la relâcher garde ce que l'on vise.
  await page.keyboard.down('KeyG');
  const wheel = page.getByRole('radiogroup', { name: 'Ce que cherche le flair' });
  await expect(wheel.getByRole('radio', { name: 'Canetons' })).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await expect(wheel.getByRole('radio', { name: 'Tout' })).toBeChecked();
  const box = (await wheel.boundingBox())!;
  await page.mouse.move(box.x + box.width - 40, box.y + box.height / 2);
  await expect(wheel.getByRole('radio', { name: 'Offres' })).toBeChecked();
  await page.keyboard.up('KeyG');
  await expect(wheel).toBeHidden();
  await expect(page.getByRole('button', { name: 'Flair, Offres' })).toBeVisible();
});

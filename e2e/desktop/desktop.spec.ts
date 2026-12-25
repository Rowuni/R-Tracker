import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { CLIENT_HEADER } from '../../shared/http';
import type { AssistantState } from '../../shared/assistant';
import type { SystemStatus } from '../../shared/system';

/** R_TRACKER_EXE : l'exécutable empaqueté (release/win-unpacked/R-Tracker.exe…), sinon build/desktop lancé par Electron. */
const EXE = process.env.R_TRACKER_EXE ? resolve(process.env.R_TRACKER_EXE) : undefined;
const RESOURCES = EXE ? join(dirname(EXE), process.platform === 'darwin' ? '../Resources' : 'resources') : '';
/** Dossier de mcp.cjs : un relais vers app.asar dans le paquet. */
const APP_DIR = EXE ? join(RESOURCES, 'app') : resolve('build', 'desktop');
const PORT = 3299;
const URL_ = `http://localhost:${PORT}`;

let dataDir = '';
let configDir = '';
let app: ElectronApplication | null = null;

// XDG_CONFIG_HOME : sous Linux, le lancement à l'ouverture de session s'écrit là, pas dans le vrai dossier de la personne.
const env = () => ({ ...process.env, STAGE_DATA_DIR: dataDir, PORT: String(PORT), STAGE_NOTIFICATIONS: 'off', LANG: 'fr_FR.UTF-8', XDG_CONFIG_HOME: configDir });

const UI_LANG = process.env.R_TRACKER_TEST_LANG ?? 'fr';

async function launch(...args: string[]): Promise<ElectronApplication> {
  const flags = [`--lang=${UI_LANG}`, ...args];
  app = await electron.launch(EXE ? { executablePath: EXE, args: flags, env: env() } : { args: [APP_DIR, ...flags], env: env() });
  return app;
}

/** Seule la fenêtre de l'application reçoit le jeton : les appels partent de sa page. */
async function api<T>(path: string, init: { method?: string; body?: string } = {}): Promise<T> {
  const page = await app!.firstWindow();
  await page.waitForURL(`${URL_}/**`);
  const res = await page.evaluate(async ({ path, init, header }) => {
    const response = await fetch(path, { ...init, headers: { [header]: '1', 'content-type': 'application/json' } });
    return { ok: response.ok, body: (await response.json()) as { data: unknown } };
  }, { path, init, header: CLIENT_HEADER });
  expect(res.ok).toBe(true);
  return res.body.data as T;
}

/** Sans fenêtre au lancement : on l'ouvre comme en cliquant sur l'icône. */
async function openWindow(electronApp: ElectronApplication): Promise<void> {
  await electronApp.evaluate(({ app }) => void app.emit('activate'));
  await electronApp.firstWindow();
}

/**
 * Comme un clic sur la croix. Sous Windows, la demande doit venir du système : BrowserWindow.close()
 * suit un autre chemin dans Electron, qui cachait un processus resté en vie (#55).
 */
async function clickClose(electronApp: ElectronApplication): Promise<void> {
  if (process.platform === 'win32') {
    const pid = await electronApp.evaluate(() => process.pid);
    execFileSync('powershell', ['-NoProfile', '-Command', `if (-not (Get-Process -Id ${pid}).CloseMainWindow()) { exit 1 }`]);
    return;
  }
  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
}

/** La boîte de dialogue du système échappe à Playwright : on répond à sa place, et on compte les questions. */
async function answerDialogs(electronApp: ElectronApplication, response: number): Promise<void> {
  await electronApp.evaluate(({ dialog }, answer) => {
    const asked = globalThis as { questions?: number };
    asked.questions = 0;
    dialog.showMessageBox = () => {
      asked.questions = (asked.questions ?? 0) + 1;
      return Promise.resolve({ response: answer, checkboxChecked: false });
    };
  }, response);
}

const questions = (electronApp: ElectronApplication) => electronApp.evaluate(() => (globalThis as { questions?: number }).questions);

const DISCARD = 0;
const CANCEL = 1;

async function healthy(): Promise<boolean> {
  try {
    return (await fetch(`${URL_}/api/health`)).ok;
  } catch {
    return false;
  }
}

test.beforeAll(() => {
  test.skip(!existsSync(EXE ? join(RESOURCES, 'app.asar') : join(APP_DIR, 'main.cjs')), 'Lancez d’abord : node scripts/build-desktop.mjs');
});

test.beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'r-tracker-desktop-'));
  configDir = mkdtempSync(join(tmpdir(), 'r-tracker-config-'));
});

test.afterEach(async () => {
  await app?.close().catch(() => undefined);
  app = null;
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  rmSync(configDir, { recursive: true, force: true });
});

test('ouvre l’interface dans sa propre fenêtre, avec les données dans le dossier de l’utilisateur', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await expect(page).toHaveTitle('R-Tracker');
  await expect(page.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();
  expect(page.url()).toBe(`${URL_}/`);

  const status = await api<{ dataFile: string; packaged: boolean }>('/api/system');
  expect(status).toMatchObject({ dataFile: join(dataDir, 'r-tracker.db'), packaged: true });
  // Le profil de la fenêtre ne se mélange pas aux données.
  expect(existsSync(join(dataDir, 'electron'))).toBe(true);

  // Seul le presse-papiers (boutons Copier) est permis à la page.
  expect(await page.evaluate(() => navigator.clipboard.writeText('R-Tracker').then(() => 'ok', (e: Error) => e.name))).toBe('ok');
  expect(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'ok', (e: Error) => e.name))).not.toBe('ok');
});

test('dessine sa barre de titre, assortie au thème de l’interface', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await expect(page.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();
  // Boutons de la fenêtre dessinés par le système par-dessus la page, barre dessinée par l'interface.
  expect(await page.evaluate(() => (navigator as Navigator & { windowControlsOverlay?: { visible: boolean } }).windowControlsOverlay?.visible)).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('header')!).height)).toBe('37px');
  await page.locator('header [data-tour="command"]').click();
  await expect(page.getByPlaceholder('Rechercher une entreprise, un poste, une page…')).toBeVisible();
  await page.keyboard.press('Escape');

  // Plein écran : la barre suit les boutons de la fenêtre (gardés sous Windows, cachés sous macOS).
  const offset = () => page.evaluate(() => {
    const probe = Object.assign(document.createElement('div'), { style: 'position:fixed;top:var(--titlebar)' });
    document.body.append(probe);
    const { top } = probe.getBoundingClientRect();
    probe.remove();
    return top;
  });
  const controls = () => page.evaluate(() => (navigator as Navigator & { windowControlsOverlay?: { visible: boolean } }).windowControlsOverlay?.visible ?? false);
  // Ce que le système annonce (boutons de la fenêtre), ce que l'interface en fait (barre, décalage).
  const frame = async () => `${await controls()}:${await page.locator('header [data-tour="command"]').isVisible()}:${await offset()}`;
  expect(await frame()).toBe('true:true:36');
  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(true));
  await expect.poll(() => electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen())).toBe(true);
  await expect.poll(frame).toMatch(/^(true:true:36|false:false:0)$/);
  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(false));
  await expect(page.locator('header [data-tour="command"]')).toBeVisible();
  await expect.poll(offset).toBe(36);

  test.skip(process.platform === 'darwin', 'macOS : boutons de la fenêtre sans couleur à assortir');
  await electronApp.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows();
    const calls: unknown[] = [];
    (globalThis as { overlay?: unknown[] }).overlay = calls;
    const original = win.setTitleBarOverlay.bind(win);
    win.setTitleBarOverlay = (options) => {
      calls.push(options);
      original(options);
    };
  });
  await page.evaluate(() => localStorage.setItem('r-tracker:theme', 'dark'));
  await page.reload();
  await expect.poll(() => electronApp.evaluate(() => (globalThis as { overlay?: unknown[] }).overlay?.at(-1))).toEqual({ color: '#0f1114', symbolColor: '#e4e4e7', height: 36 });
});

test('pendant la visite, laisse la barre de titre intacte et place la bulle sous la recherche', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await page.getByRole('button', { name: 'Tutoriel' }).click();
  const card = page.locator('[data-tour-card]');
  await expect(page.locator('[data-tour-veil]')).toHaveCSS('clip-path', 'inset(36px 0px 0px)');

  // Jusqu'à l'étape qui montre la recherche, dans la barre de titre.
  const title = card.getByRole('heading');
  for (let i = 0; i < 30 && (await title.textContent()) !== 'Tout retrouver'; i += 1) {
    const current = (await title.textContent()) ?? '';
    await card.locator('button', { hasText: /Commencer|Suivant|Passer cette étape/ }).click();
    await expect(title).not.toHaveText(current);
  }
  const search = (await page.locator('header [data-tour="command"]').boundingBox())!;
  await expect.poll(async () => (await card.boundingBox())!.y).toBeGreaterThanOrEqual(search.y + search.height);
});

test('ouvre les liens externes dans le navigateur, jamais dans l’application', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await expect(page.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();
  await electronApp.evaluate(({ shell }) => {
    const opened: string[] = [];
    (globalThis as { opened?: string[] }).opened = opened;
    shell.openExternal = async (url: string) => {
      opened.push(url);
    };
  });

  await page.evaluate(() => {
    window.open('https://example.com/offre', '_blank');
    window.open('file:///C:/Windows/System32/calc.exe', '_blank');
  });
  await expect.poll(() => electronApp.evaluate(() => (globalThis as { opened?: string[] }).opened)).toEqual(['https://example.com/offre']);
  expect(electronApp.windows()).toHaveLength(1);

  // Navigation vers un autre site : la fenêtre reste sur R-Tracker.
  await page.evaluate(() => {
    window.location.href = 'https://example.org/';
  });
  await expect.poll(() => electronApp.evaluate(() => (globalThis as { opened?: string[] }).opened?.length)).toBe(2);
  expect(page.url()).toBe(`${URL_}/`);
});

test('fermer la fenêtre garde R-Tracker en marche ; Arrêter R-Tracker le quitte proprement', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await expect(page.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();

  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await expect.poll(() => electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())).toBe(false);
  expect(await healthy()).toBe(true);

  const exited = new Promise((done) => electronApp.process().once('exit', done));
  await api('/api/system/quit', { method: 'POST' });
  await exited;
  app = null;
  expect(await healthy()).toBe(false);
});

test('sans « Garder R-Tracker ouvert », fermer la fenêtre quitte R-Tracker, qui se relance normalement', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await page.goto(`${URL_}/parametres`);
  const option = page.getByRole('switch', { name: 'Garder R-Tracker ouvert quand sa fenêtre est fermée' });
  await expect(option).toBeChecked();
  await option.click();
  await expect(option).not.toBeChecked();

  const exited = new Promise((done) => electronApp.process().once('exit', done));
  await clickClose(electronApp);
  await exited;
  app = null;
  expect(await healthy()).toBe(false);

  // Un processus resté en vie garderait le verrou : la relance n'ouvrirait qu'une fenêtre blanche (#55).
  const again = await (await launch()).firstWindow();
  await expect(again.getByRole('heading', { name: 'Par où commencer ?' })).toBeVisible();
});

test('quitter avec une fiche non enregistrée demande confirmation, puis arrête vraiment R-Tracker', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await page.goto(`${URL_}/candidatures?app=new`);
  const company = page.getByRole('dialog').getByRole('textbox').first();
  await company.fill('Entreprise non enregistrée');
  const quit = () => electronApp.evaluate(({ app }) => {
    setTimeout(() => app.quit(), 0);
  });

  await answerDialogs(electronApp, CANCEL);
  await quit();
  await expect.poll(() => questions(electronApp)).toBe(1);
  // Annuler ne change rien : la saisie est là, et R-Tracker répond toujours.
  await expect(company).toHaveValue('Entreprise non enregistrée');
  expect(await healthy()).toBe(true);

  // Annuler ne désactive ni la question suivante, ni la fermeture vers l'horloge.
  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  const visible = () => electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible());
  await expect.poll(visible).toBe(false);
  await quit();
  await expect.poll(() => questions(electronApp)).toBe(2);
  expect(await visible()).toBe(true);

  await answerDialogs(electronApp, DISCARD);
  const exited = new Promise((done) => electronApp.process().once('exit', done));
  await quit();
  await exited;
  app = null;
  expect(await healthy()).toBe(false);
});

test('refuse l’API aux autres programmes de l’ordinateur', async () => {
  const electronApp = await launch();
  await electronApp.firstWindow();
  await expect.poll(healthy, { timeout: 20_000 }).toBe(true);
  expect((await fetch(`${URL_}/api/backup`, { headers: { [CLIENT_HEADER]: '1' } })).status).toBe(401);
});

test('ne sert pas son interface à un navigateur', async () => {
  const electronApp = await launch();
  await electronApp.firstWindow();
  await expect.poll(healthy, { timeout: 20_000 }).toBe(true);
  expect((await fetch(`${URL_}/`)).status).toBe(403);
});

test('lancé à l’ouverture de session, tourne sans fenêtre', async () => {
  const electronApp = await launch('--background');
  await expect.poll(healthy, { timeout: 20_000 }).toBe(true);
  expect(electronApp.windows()).toHaveLength(0);
});

test('« On m’appelle » : le raccourci est pris, ouvre la recherche sans recharger la page, et se coupe', async () => {
  const electronApp = await launch();
  const page = await electronApp.firstWindow();
  await page.waitForURL(`${URL_}/**`);
  const registered = () => electronApp.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+R'));
  const { callShortcut } = await api<SystemStatus>('/api/system');
  expect(callShortcut).toMatchObject({ available: true, enabled: true });
  // Un autre logiciel de l'ordinateur peut déjà l'utiliser : l'application le dit au lieu de se taire.
  expect(await registered()).toBe(!callShortcut.busy);

  await page.evaluate(() => { (globalThis as { kept?: boolean }).kept = true; });
  await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript("window.dispatchEvent(new Event('r-tracker:call'))"));
  await expect(page.getByRole('dialog').getByRole('textbox')).toBeFocused();
  expect(await page.evaluate(() => (globalThis as { kept?: boolean }).kept)).toBe(true);

  await api('/api/system/call-shortcut', { method: 'PUT', body: JSON.stringify({ enabled: false }) });
  expect(await registered()).toBe(false);
});

test('le serveur MCP de l’application répond avec le moteur Node d’Electron', async () => {
  const electronApp = await launch('--background');
  await expect.poll(healthy, { timeout: 20_000 }).toBe(true);
  await openWindow(electronApp);
  const { mcp } = await api<AssistantState>('/api/assistant');
  expect(mcp.command).toBe(EXE ?? mcp.command);
  expect(mcp.args).toEqual([resolve(APP_DIR, 'mcp.cjs')]);
  expect(mcp.env).toEqual({ ELECTRON_RUN_AS_NODE: '1' });
  await electronApp.close();
  app = null;

  // Comme Claude Desktop : rien d'autre que la commande et son environnement.
  const transport = new StdioClientTransport({ command: mcp.command, args: mcp.args, env: { ...mcp.env, STAGE_DATA_DIR: dataDir } });
  const client = new Client({ name: 'e2e', version: '1.0.0' });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toContain('find_applications');
  } finally {
    await client.close();
  }
});

test('annonce comment se désinstaller, selon le système', async () => {
  const electronApp = await launch();
  await electronApp.firstWindow();
  const { uninstall } = await api<SystemStatus>('/api/system');
  expect(uninstall.dataFolder).toBe(dataDir);
  // Windows : sans programme de désinstallation à côté de l'exécutable (dossier décompressé), rien n'est proposé.
  if (process.platform === 'win32') expect(uninstall).toMatchObject({ available: false, method: null });
  else if (process.platform === 'darwin') expect(uninstall).toMatchObject({ available: true, method: 'trash' });
  else expect(uninstall).toMatchObject({ available: true, method: 'package', command: 'sudo apt remove r-tracker' });
});

test('désinstaller en supprimant les données : R-Tracker s’arrête, ses fichiers disparaissent, les autres restent', async () => {
  // Ailleurs, la désinstallation appelle le vrai programme de désinstallation ou met l'application à la corbeille.
  test.skip(process.platform !== 'linux', 'Essayée seulement sous Linux (paquet : rien d’extérieur n’est lancé)');
  const electronApp = await launch();
  await electronApp.firstWindow();
  writeFileSync(join(dataDir, 'mes-notes.txt'), 'à moi');

  const exited = new Promise((done) => electronApp.process().once('exit', done));
  await api('/api/system/uninstall', { method: 'POST', body: JSON.stringify({ deleteData: true, confirm: 'SUPPRIMER' }) });
  await exited;
  app = null;
  expect(await healthy()).toBe(false);
  // Le nettoyage tourne après l'arrêt : il attend la fin de R-Tracker avant de supprimer.
  await expect.poll(() => readdirSync(dataDir), { timeout: 20_000 }).toEqual(['mes-notes.txt']);
});

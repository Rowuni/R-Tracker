// Processus principal de l'application de bureau. Assemblé par scripts/build-desktop.mjs.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BrowserWindow, Menu, Notification, Tray, app, dialog, nativeTheme, screen, session, shell } from 'electron';
import electronUpdater from 'electron-updater';
import { BROWSER_PARTITION } from '../shared/browser';
import { translator } from '../shared/i18n';
import { BACKGROUND_FLAG, createAutostart } from '../server/autostart';
import { PACKAGED, appImageMcpDir, databaseFile, helperLaunch, userDataDir } from '../server/config';
import type { Uninstaller } from '../server/desktop';
import { DEFAULT_PORT, portFrom, startServer, type RunningServer } from '../server/start';
import type { RemovalPlan } from '../server/uninstall';
import { browserUserAgent, guestAllowed, guestPreferences, isWebUrl, withoutPasskeys } from './browser';
import { encodePlan, type CleanupPlan } from './cleanup';
import { removeLegacyWeb } from './legacy';
import { createElectronNotifier } from './notifications';
import { removalFor, type Removal } from './uninstall';
import { createUpdater, updatesInstallable } from './updater';
import { MIN_SIZE, TITLE_BAR_HEIGHT, externalUrl, isAppUrl, restoreBounds, titleBarColors, withApiToken, type Bounds } from './window';

/** Identique à appId dans electron-builder.yml : Windows y rattache les notifications. */
const APP_ID = 'io.github.rowuni.r-tracker';
const BACKGROUND = process.argv.includes(BACKGROUND_FLAG);
let portProblem: string | null = null;
const PORT = (() => {
  try {
    return portFrom(process.env);
  } catch (error) {
    // Signalé dans une boîte de dialogue une fois l'application prête.
    portProblem = error instanceof Error ? error.message : String(error);
    return DEFAULT_PORT;
  }
})();
const URL_ = `http://localhost:${PORT}`;
/** Nouveau à chaque lancement, gardé en mémoire : ce qui distingue la fenêtre d'un autre programme. */
const API_TOKEN = randomBytes(32).toString('hex');
/** Hors d'app.asar (asarUnpack) : le système lit ces fichiers lui-même. */
const ICONS = join(__dirname, 'icons').replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');
/** Windows : .ico à plusieurs tailles, net à toutes les échelles d'affichage. */
const APP_ICON = join(ICONS, process.platform === 'win32' ? 'icon.ico' : 'icon.png');

// Avant « ready » : le profil de la fenêtre va à côté des données, dans un sous-dossier.
const dataFile = databaseFile();
const dataDir = dataFile === ':memory:' ? userDataDir() : dirname(dataFile);
app.setPath('userData', join(dataDir, 'electron'));
app.setAppUserModelId(APP_ID);
// L'AppImage est montée ailleurs à chaque lancement : on garde le chemin du fichier.
const autostart = createAutostart(PACKAGED, { execPath: process.env.APPIMAGE ?? process.execPath });

let server: RunningServer | null = null;
let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let stopped = false;
/** La confirmation de sortie est affichée : une seconde demande n'en ouvre pas une autre. */
let asking = false;
/** Fenêtre demandée avant que le serveur écoute : affichée dès qu'il est prêt. */
let windowWanted = !BACKGROUND;
let hint: Notification | null = null;

/** Une page qui ne répond plus ne doit pas empêcher de quitter. */
const PAGE_TIMEOUT_MS = 1000;

const windowStateFile = () => join(app.getPath('userData'), 'window.json');
const trayHintFile = () => join(app.getPath('userData'), 'tray-hint');

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function saveBounds(win: BrowserWindow): void {
  const bounds: Bounds = { ...win.getNormalBounds(), maximized: win.isMaximized() };
  try {
    writeFileSync(windowStateFile(), JSON.stringify(bounds));
  } catch {
    // taille par défaut au prochain lancement
  }
}

function openOutside(target: string): void {
  const url = externalUrl(target);
  if (url !== null) void shell.openExternal(url);
}

function createWindow(target: string): BrowserWindow {
  const bounds = restoreBounds(readJson(windowStateFile()), screen.getAllDisplays().map((d) => d.workArea));
  const background = nativeTheme.shouldUseDarkColors ? '#0f1114' : '#f3f4f6';
  const win = new BrowserWindow({
    ...bounds,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    title: 'R-Tracker',
    // macOS prend l'icône du paquet .app.
    icon: process.platform === 'darwin' ? undefined : APP_ICON,
    backgroundColor: background,
    // Barre de titre dessinée par l'interface ; les boutons de la fenêtre restent ceux du système.
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...titleBarColors(background), height: TITLE_BAR_HEIGHT },
    trafficLightPosition: { x: 14, y: (TITLE_BAR_HEIGHT - 14) / 2 },
    autoHideMenuBar: true,
    // webviewTag : navigateur du jeu, dont chaque vue passe par hostBrowser.
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true },
  });
  hostBrowser(win);
  // L'interface annonce sa couleur de fond (thème, palette) : les boutons de la fenêtre la suivent.
  win.webContents.on('did-change-theme-color', (_event, color) => {
    const colors = titleBarColors(color);
    if (colors !== null && process.platform !== 'darwin' && !win.isDestroyed()) win.setTitleBarOverlay({ ...colors, height: TITLE_BAR_HEIGHT });
  });
  win.once('ready-to-show', () => {
    if (bounds.maximized) win.maximize();
    win.show();
  });
  // Liens vers les offres, GitHub… : dans le navigateur, jamais dans une fenêtre sans barre d'adresse.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url, URL_)) return;
    event.preventDefault();
    openOutside(url);
  });
  // Fermer la fenêtre garde les rappels : R-Tracker reste près de l'horloge, sauf réglage contraire.
  win.on('close', (event) => {
    saveBounds(win);
    if (quitting) return;
    event.preventDefault();
    if (server?.keepRunning() === false) {
      quit();
      return;
    }
    win.hide();
    explainTray();
  });
  // Windows, fin de session : pas de before-quit, et une fenêtre qui refuse de se fermer bloquerait l'arrêt.
  win.on('session-end', () => {
    quitting = true;
    void server?.shutdown().catch(() => undefined);
  });
  win.on('closed', () => {
    if (window === win) window = null;
  });
  load(win, target);
  return win;
}

/** Navigateur du jeu : ses nouvelles fenêtres restent dans la même vue, et rien d'autre que le web ne s'y ouvre. */
function hostBrowser(win: BrowserWindow): void {
  win.webContents.on('will-attach-webview', (event, preferences, params) => {
    if (!guestAllowed(params)) {
      event.preventDefault();
      return;
    }
    const imposed = guestPreferences({ ...preferences });
    for (const name of Object.keys(preferences)) delete (preferences as Record<string, unknown>)[name];
    Object.assign(preferences, imposed);
  });
  win.webContents.on('did-attach-webview', (_event, guest) => {
    guest.setWindowOpenHandler(({ url }) => {
      if (isWebUrl(url)) void guest.loadURL(url).catch(() => undefined);
      return { action: 'deny' };
    });
    guest.on('will-navigate', (event, url) => {
      if (!isWebUrl(url)) event.preventDefault();
    });
  });
}

/** Ni caméra, ni position, ni notifications pour les sites ; et aucun ne peut joindre R-Tracker. */
function isolateBrowser(): void {
  const browser = session.fromPartition(BROWSER_PARTITION);
  browser.setUserAgent(browserUserAgent(browser.getUserAgent()));
  const allowed = (permission: string) => permission === 'fullscreen' || permission === 'clipboard-sanitized-write';
  browser.setPermissionRequestHandler((_contents, permission, callback) => callback(allowed(permission)));
  browser.setPermissionCheckHandler((_contents, permission) => allowed(permission));
  const local = [`http://localhost:${PORT}/*`, `http://127.0.0.1:${PORT}/*`, `http://[::1]:${PORT}/*`];
  browser.webRequest.onBeforeRequest({ urls: local }, (_details, callback) => callback({ cancel: true }));
  browser.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame', 'subFrame'] }, ({ responseHeaders }, callback) => callback({ responseHeaders: withoutPasskeys(responseHeaders) }));
}

/** Un échec (page interrompue par une autre navigation) n'a rien à signaler. */
function load(win: BrowserWindow, target: string): void {
  win.loadURL(target).catch(() => undefined);
}

function showWindow(target: string = URL_): void {
  // Le serveur s'arrête : une fenêtre ouverte maintenant resterait blanche.
  if (quitting) return;
  if (server === null) {
    windowWanted = true;
    return;
  }
  if (window === null || window.isDestroyed()) {
    window = createWindow(target);
    return;
  }
  if (target !== URL_ && isAppUrl(target, URL_)) load(window, target);
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

/** La première fois seulement : sinon l'application semble avoir disparu. */
function explainTray(): void {
  if (existsSync(trayHintFile()) || !Notification.isSupported()) return;
  const t = texts();
  // Gardée en mémoire : sinon elle peut disparaître avant de s'afficher.
  hint = new Notification({ title: t('R-Tracker reste ouvert'), body: t('Vos rappels continuent. Pour l’arrêter, choisissez Quitter dans le menu de son icône, près de l’horloge.') });
  hint.show();
  try {
    mkdirSync(dirname(trayHintFile()), { recursive: true });
    writeFileSync(trayHintFile(), '');
  } catch {
    // le message reviendra
  }
}

function texts() {
  return translator(app.getLocale().toLowerCase().startsWith('fr') ? 'fr' : 'en');
}

function createTray(): Tray {
  const t = texts();
  const icon = { darwin: 'trayTemplate.png', win32: 'icon.ico' }[process.platform as string] ?? 'tray.png';
  const created = new Tray(join(ICONS, icon));
  created.setToolTip('R-Tracker');
  created.setContextMenu(
    Menu.buildFromTemplate([
      { label: t('Ouvrir R-Tracker'), click: () => showWindow() },
      { type: 'separator' },
      { label: t('Quitter'), click: () => quit() },
    ]),
  );
  created.on('click', () => showWindow());
  return created;
}

function quit(): void {
  app.quit();
}

/** Pose à la page la question qu'un navigateur lui pose avant de la fermer (beforeunload). */
async function hasUnsavedChanges(win: BrowserWindow): Promise<boolean> {
  const answer = win.webContents
    .executeJavaScript("!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))")
    .then((unsaved: unknown) => unsaved === true)
    .catch(() => false);
  const silence = new Promise<boolean>((done) => setTimeout(() => done(false), PAGE_TIMEOUT_MS));
  return Promise.race([answer, silence]);
}

/** Vrai s'il n'y a rien à perdre, ou si la personne accepte de le perdre. */
async function mayQuit(): Promise<boolean> {
  const win = window;
  if (win === null || win.isDestroyed() || !(await hasUnsavedChanges(win))) return true;
  // Fenêtre cachée près de l'horloge : on montre ce qui serait perdu.
  showWindow();
  const t = texts();
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    title: 'R-Tracker',
    message: t('Abandonner les modifications ?'),
    detail: t('Les changements non enregistrés seront perdus.'),
    buttons: [t('Abandonner'), t('Annuler')],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  return response === 0;
}

function stopServerAndQuit(running: RunningServer): void {
  quitting = true;
  running
    .shutdown()
    .catch((error: unknown) => console.error('[arrêt]', error))
    .finally(() => {
      stopped = true;
      app.quit();
    });
}

/** Le serveur tourne encore pendant la question : annuler laisse R-Tracker utilisable. */
async function confirmThenQuit(running: RunningServer): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    if (await mayQuit()) stopServerAndQuit(running);
  } finally {
    asking = false;
  }
}

/**
 * Le serveur est arrêté : la fenêtre ne doit plus pouvoir retenir l'application. Un simple close() le
 * permettrait (fiche non enregistrée, fermeture annulée plus tôt), et R-Tracker resterait en vie sans
 * serveur : le relancer n'ouvrirait qu'une fenêtre blanche (#55).
 */
function closeForGood(): void {
  if (window === null || window.isDestroyed()) return;
  saveBounds(window);
  window.destroy();
}

/** Le serveur s'arrête avant l'application : la base est refermée proprement. */
app.on('before-quit', (event) => {
  if (stopped || server === null) {
    quitting = true;
    closeForGood();
    tray?.destroy();
    return;
  }
  event.preventDefault();
  // Arrêt déjà décidé (mise à jour, désinstallation, fin de session) : plus rien à demander.
  if (quitting) stopServerAndQuit(server);
  else void confirmThenQuit(server);
});

// Fenêtres cachées, pas fermées : rien à faire, l'icône garde l'application.
app.on('window-all-closed', () => undefined);

/** Arrête le serveur puis installe la mise à jour. En cas d'échec, relance l'ancienne version. */
async function installAndRestart(apply: () => boolean): Promise<void> {
  quitting = true;
  try {
    await server?.shutdown();
    stopped = true;
    if (!apply()) throw new Error('Aucune mise à jour prête');
  } catch (error) {
    console.error('[mise à jour]', error);
    app.relaunch();
    app.exit(0);
  }
}

/** Lance le nettoyage, qui attend la fin de R-Tracker : Windows verrouille les fichiers d'un programme qui tourne. */
async function startCleanup(plan: RemovalPlan, removal: Removal, deleteData: boolean): Promise<void> {
  const cleanup: CleanupPlan = {
    pid: process.pid,
    ...plan,
    // Silencieux : tout a déjà été demandé dans l'interface. --delete-app-data enlève aussi ce que Windows a pu y recréer.
    then: removal.method === 'uninstaller' ? { command: removal.program, args: ['/S', '/currentuser', ...(deleteData ? ['--delete-app-data'] : [])] } : null,
  };
  const launch = helperLaunch('cleanup.cjs');
  const child = spawn(launch.command, [...launch.args, encodePlan(cleanup)], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, ...launch.env },
  });
  // Une erreur de lancement arrive après coup : on l'attend, sans quoi R-Tracker quitterait sans rien nettoyer.
  await new Promise<void>((started, failed) => {
    child.once('error', failed);
    child.once('spawn', () => started());
  });
  child.unref();
}

/** macOS et AppImage : l'application part à la corbeille, d'où la personne peut la récupérer. */
async function moveToTrash(path: string): Promise<void> {
  try {
    await shell.trashItem(path);
  } catch (error) {
    console.error('[désinstallation]', error);
    dialog.showErrorBox('R-Tracker', texts()('R-Tracker n’a pas pu mettre {0} à la corbeille : supprimez-le vous-même.', path));
  }
}

/** Arrête R-Tracker proprement (base fermée), lance le nettoyage, retire l'application, puis quitte. */
function createUninstaller(removal: Removal): Uninstaller {
  return {
    method: removal.method,
    command: removal.method === 'package' ? removal.command : null,
    async run(plan, deleteData) {
      quitting = true;
      const startedAtLogin = autostart.enabled();
      try {
        await server?.shutdown();
        try {
          // Sinon le système tenterait de lancer, à chaque ouverture de session, un programme disparu.
          autostart.set(false);
        } catch (error) {
          console.error('[désinstallation]', error);
        }
        await startCleanup(plan, removal, deleteData);
        if (removal.method === 'trash') await moveToTrash(removal.path);
      } catch (error) {
        console.error('[désinstallation]', error);
        // R-Tracker reste installé : il doit se relancer à l'ouverture de session comme avant.
        try {
          autostart.set(startedAtLogin);
        } catch (restoreError) {
          console.error('[désinstallation]', restoreError);
        }
        dialog.showErrorBox('R-Tracker', texts()('La désinstallation n’a pas pu démarrer : {0}', error instanceof Error ? error.message : String(error)));
        app.relaunch();
        app.exit(1);
        return;
      }
      tray?.destroy();
      app.exit(0);
    },
  };
}

/** Seule l'écriture dans le presse-papiers (boutons Copier) sert à l'interface. */
function restrictPermissions(): void {
  const allowed = (permission: string) => permission === 'clipboard-sanitized-write';
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(allowed(permission)));
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => allowed(permission));
}

/** Seule la fenêtre passe par cette session : un autre programme n'obtient pas le jeton. */
function signRequests(): void {
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    callback({ requestHeaders: withApiToken(details.url, details.requestHeaders, URL_, API_TOKEN) });
  });
}

/**
 * Les IA lancent le serveur MCP depuis un chemin stable, que le dossier monté de l'AppImage n'est pas.
 * Le nettoyage de la désinstallation survit à R-Tracker de la même façon.
 */
function copyMcpForAppImage(): void {
  if (!PACKAGED || process.env.APPIMAGE === undefined) return;
  try {
    const dir = appImageMcpDir();
    mkdirSync(dir, { recursive: true });
    for (const script of ['mcp.cjs', 'cleanup.cjs']) copyFileSync(join(__dirname, script), join(dir, script));
  } catch (error) {
    console.error('[mcp]', error);
  }
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  // Relancer R-Tracker ouvre la fenêtre de celui qui tourne.
  app.on('second-instance', (_event, argv) => {
    if (!argv.includes(BACKGROUND_FLAG)) showWindow();
  });
  app.on('activate', () => showWindow());

  await app.whenReady();
  const t = texts();
  if (portProblem !== null) {
    dialog.showErrorBox('R-Tracker', t('R-Tracker n’a pas pu démarrer : {0}', portProblem));
    app.exit(1);
    return;
  }
  restrictPermissions();
  signRequests();
  isolateBrowser();
  copyMcpForAppImage();
  // macOS : sans menu, ni copier-coller ni Cmd+Q.
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);

  const notifier = createElectronNotifier({
    supported: () => Notification.isSupported(),
    create: (options) => new Notification(options),
    open: (url) => showWindow(url),
  });
  const removal = removalFor({ platform: process.platform, packaged: PACKAGED, execPath: process.execPath, appImage: process.env.APPIMAGE, exists: existsSync });
  const updater = createUpdater(electronUpdater.autoUpdater, updatesInstallable({ packaged: PACKAGED, platform: process.platform, env: process.env }));

  try {
    server = await startServer({
      port: PORT,
      webDir: join(__dirname, 'web'),
      packaged: PACKAGED,
      windowed: true,
      send: notifier.send,
      autostart,
      installer: updater,
      uninstaller: removal === null ? null : createUninstaller(removal),
      quit,
      restart: () => void installAndRestart(() => updater.apply()),
      show: (path) => showWindow(new URL(path, URL_).href),
      apiToken: API_TOKEN,
    });
  } catch (error) {
    const busy = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
    dialog.showErrorBox(
      'R-Tracker',
      busy
        ? t('Le port {0} est déjà utilisé. Une autre copie de R-Tracker (ancienne version ou code source) est peut-être ouverte : fermez-la, puis relancez R-Tracker.', PORT)
        : t('R-Tracker n’a pas pu démarrer : {0}', error instanceof Error ? error.message : String(error)),
    );
    app.exit(1);
    return;
  }

  tray = createTray();
  if (windowWanted) showWindow();
  if (PACKAGED) removeLegacyWeb(dataDir);
}

/** Une erreur après le démarrage du serveur ne doit pas laisser R-Tracker tourner sans fenêtre. **/
async function abort(error: unknown): Promise<void> {
  console.error('[démarrage]', error);
  await server?.shutdown().catch(() => undefined);
  const t = app.isReady() ? texts() : translator('fr');
  dialog.showErrorBox('R-Tracker', t('R-Tracker n’a pas pu démarrer : {0}', error instanceof Error ? error.message : String(error)));
  app.exit(1);
}

main().catch(abort);

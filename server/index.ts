import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createApp, createAppRunner } from './app';
import { BACKGROUND_FLAG, createAutostart } from './autostart';
import { openBrowser, openFolder } from './browser';
import { PACKAGED, ROOT, adoptLegacyDatabase, databaseFile } from './config';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createDesktop, inertDesktop } from './desktop';
import { captureErrors, ERROR_LOG_NAME } from './error-log';
import { cloudFolders } from './folders';
import { createSystemNotifier, notificationsSupported } from './notify';
import { relaunch } from './relaunch';
import { createServices } from './services';
import { createInstaller } from './services/self-update';
import { createUpdateChecker } from './services/updates';
import { REPOSITORY, VERSION } from './version';

/** Lancé à l'ouverture de session : ni navigateur, ni messages, ni fenêtre. */
const BACKGROUND = process.argv.includes(BACKGROUND_FLAG);

// Windows ouvre une console pour l'exécutable : il se relance aussitôt sans fenêtre et rend la main.
if (BACKGROUND && PACKAGED && process.platform === 'win32' && !process.env.STAGE_DETACHED) {
  spawn(process.execPath, [BACKGROUND_FLAG], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, STAGE_DETACHED: '1' },
  }).unref();
  process.exit(0);
}

const PORT = Number(process.env.PORT ?? 18742);
const HOST = '127.0.0.1';
if (!Number.isInteger(PORT) || PORT <= 0 || PORT > 65_535) {
  throw new Error(`PORT invalide : ${process.env.PORT}`);
}

/** Démonstration : données fictives dans une base jetable, les vraies données ne sont pas ouvertes. */
const DEMO_DIR = process.argv.includes('--demo') ? mkdtempSync(join(tmpdir(), 'r-tracker-demo-')) : null;
const DB_FILE = DEMO_DIR ? join(DEMO_DIR, 'demo.db') : databaseFile();
if (!DEMO_DIR) adoptLegacyDatabase(DB_FILE);
const DIST = process.env.STAGE_WEB_DIR ?? resolve(ROOT, 'dist');
/** L'exécutable autonome ouvre toujours le navigateur : on le lance d'un double-clic. */
const OPEN = (PACKAGED || process.argv.includes('--open')) && !process.argv.includes('--no-open') && !BACKGROUND;
const URL_ = `http://localhost:${PORT}`;

const REAL_DATA = !DEMO_DIR && DB_FILE !== ':memory:';
const LOG_FILE = REAL_DATA ? join(dirname(DB_FILE), ERROR_LOG_NAME) : null;
if (LOG_FILE) captureErrors(LOG_FILE);

const db = openDatabase(DB_FILE);
const services = createServices({ db });
if (DEMO_DIR) services.backup.restore(demoBackup(new Date()));
const runner = createAppRunner(DB_FILE);
const installer = createInstaller({
  repo: REPOSITORY,
  execPath: PACKAGED ? process.execPath : null,
  platform: process.platform,
  arch: process.arch,
  fetch: globalThis.fetch,
});
// La démonstration ne sauvegarde rien et ne notifie personne : ses données sont fictives et jetables.
const desktop = !REAL_DATA
  ? inertDesktop(services, DB_FILE)
  : createDesktop({
      services,
      dataFile: DB_FILE,
      backupDir: join(dirname(DB_FILE), 'backups'),
      url: URL_,
      packaged: PACKAGED,
      send: createSystemNotifier(),
      notificationsSupported: process.env.STAGE_NOTIFICATIONS !== 'off' && notificationsSupported(),
      autostart: createAutostart(PACKAGED),
      suggestions: () => cloudFolders(),
      openFolder: (path) => openFolder(path),
      errorLog: LOG_FILE,
      quit: PACKAGED ? () => void shutdown() : undefined,
      installer,
      restart: PACKAGED ? () => void shutdown(() => relaunch(process.execPath, BACKGROUND)) : undefined,
      updates: createUpdateChecker({
        settings: services.settings,
        current: VERSION,
        repo: REPOSITORY,
        enabledByDefault: PACKAGED,
        installable: installer.supported,
        fetch: globalThis.fetch,
        now: services.now,
      }),
      runner,
    });
const app = createApp({ db, services, desktop: () => desktop, staticDir: DIST, dbFile: DB_FILE, runner });
let stopTasks: () => void = () => undefined;

const server = app.listen(PORT, HOST, (error?: Error) => {
  if (error) return; // traité par l'écouteur « error » ci-dessous
  const built = existsSync(resolve(DIST, 'index.html'));
  // Le navigateur d'abord : le démarrage des tâches lit le registre (Windows), inutile de le faire attendre.
  if (OPEN && built) openBrowser(URL_);
  if (BACKGROUND) {
    // rien à afficher : personne ne regarde
  } else if (PACKAGED) {
    console.info(`\n  R-Tracker est lancé : ${URL_}\n  Vos données : ${DB_FILE}\n\n  Gardez cette fenêtre ouverte pendant que vous utilisez l’application ; fermez-la pour l’arrêter.\n`);
  } else {
    const ui = built ? `Interface : ${URL_}` : 'Interface : http://localhost:5173 (npm run dev)';
    console.info(`\n  R-Tracker : API sur ${URL_}/api\n  ${ui}\n  Base de données : ${DB_FILE}\n`);
  }
  stopTasks = desktop.start();
});

function release(): void {
  db.close();
  if (DEMO_DIR) rmSync(DEMO_DIR, { recursive: true, force: true, maxRetries: 5 });
}

/** Le port est-il tenu par une autre instance de R-Tracker ? */
async function alreadyRunning(): Promise<boolean> {
  try {
    const res = await fetch(`${URL_}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok && ((await res.json()) as { data?: { status?: string } }).data?.status === 'ok';
  } catch {
    return false;
  }
}

/** Double-clic : la fenêtre se fermerait avant qu'on ait pu lire l'erreur. */
function exitAfterReading(code: number): void {
  if (!PACKAGED || !process.stdin.isTTY) process.exit(code);
  console.error('\n  Appuyez sur Entrée pour fermer cette fenêtre.');
  process.stdin.once('data', () => process.exit(code));
}

server.on('error', async (error: NodeJS.ErrnoException) => {
  release();
  // Au démarrage de la session, une instance tourne peut-être déjà : rien à signaler.
  if (BACKGROUND) process.exit(error.code === 'EADDRINUSE' ? 0 : 1);
  if (error.code === 'EADDRINUSE' && OPEN && (await alreadyRunning())) {
    console.info(`  R-Tracker est déjà lancé : ouverture de ${URL_}`);
    openBrowser(URL_);
    process.exit(0);
  }
  const busy = `Le port ${PORT} est déjà utilisé par un autre programme. Choisissez-en un autre avec la variable PORT.`;
  console.error(error.code === 'EADDRINUSE' ? busy : error);
  exitAfterReading(1);
});

let closing = false;

/**
 * Un second signal (Ctrl+C répété, bouton « Arrêter ») ne refait rien : la base serait fermée deux fois.
 * `then` : après une mise à jour, la nouvelle version est lancée une fois le port libéré et la base fermée.
 */
async function shutdown(then?: () => void): Promise<void> {
  if (closing) return;
  closing = true;
  stopTasks();
  await runner.dispose();
  server.close(() => {
    release();
    then?.();
    process.exit(0);
  });
  server.closeAllConnections();
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
// Fenêtre de la console fermée (Windows) ou terminal quitté : même arrêt propre, avec la dernière copie.
process.on('SIGHUP', () => void shutdown());

import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createApp, createAppRunner } from './app';
import { createAutostart, type Autostart } from './autostart';
import { openFolder } from './browser';
import { adoptLegacyDatabase, databaseFile } from './config';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createDesktop, inertDesktop, type Installer, type Uninstaller } from './desktop';
import { captureErrors, ERROR_LOG_NAME } from './error-log';
import { cloudFolders } from './folders';
import { createSystemNotifier, notificationsSupported, type SendNotification } from './notify';
import { createServices } from './services';
import { createUpdateChecker } from './services/updates';
import { REPOSITORY, VERSION } from './version';

export const DEFAULT_PORT = 18742;
const HOST = '127.0.0.1';

export interface StartOptions {
  port: number;
  webDir: string;
  /** Application installée : mises à jour vérifiées par défaut, lancement à l'ouverture de session. */
  packaged: boolean;
  /** Base jetable remplie d'exemples. */
  demo?: boolean;
  send?: SendNotification;
  autostart?: Autostart;
  /** Application de bureau : sa fenêtre peut se fermer sans arrêter le serveur. */
  windowed?: boolean;
  installer?: Installer | null;
  uninstaller?: Uninstaller | null;
  quit?: () => void;
  restart?: () => void;
}

export interface RunningServer {
  url: string;
  dataFile: string;
  /** L'interface est servie : dist/ a été construit. */
  built: boolean;
  /** Fermer la fenêtre laisse R-Tracker tourner (réglage de l'utilisateur). */
  keepRunning(): boolean;
  shutdown(): Promise<void>;
}

/** Port lu dans PORT, sinon celui de l'extension de navigateur. */
export function portFrom(env: NodeJS.ProcessEnv): number {
  const port = Number(env.PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error(`PORT invalide : ${env.PORT}`);
  return port;
}

/** Un R-Tracker répond déjà à cette adresse. */
export async function alreadyRunning(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok && ((await res.json()) as { data?: { status?: string } }).data?.status === 'ok';
  } catch {
    return false;
  }
}

/** Rejette avec l'erreur d'écoute (EADDRINUSE…) après avoir refermé la base. */
export async function startServer(options: StartOptions): Promise<RunningServer> {
  const { port, webDir, packaged, demo = false, installer = null, quit, restart } = options;
  const url = `http://localhost:${port}`;
  const demoDir = demo ? mkdtempSync(join(tmpdir(), 'r-tracker-demo-')) : null;
  const dataFile = demoDir ? join(demoDir, 'demo.db') : databaseFile();
  if (!demoDir) adoptLegacyDatabase(dataFile);

  const realData = !demoDir && dataFile !== ':memory:';
  const logFile = realData ? join(dirname(dataFile), ERROR_LOG_NAME) : null;
  if (logFile) captureErrors(logFile);

  const db = openDatabase(dataFile);
  const services = createServices({ db });
  if (demoDir) services.backup.restore(demoBackup(new Date()));
  const runner = createAppRunner(dataFile);
  const desktop = !realData
    ? inertDesktop(services, dataFile)
    : createDesktop({
        services,
        dataFile,
        backupDir: join(dirname(dataFile), 'backups'),
        url,
        packaged,
        send: options.send ?? createSystemNotifier(),
        notificationsSupported: process.env.STAGE_NOTIFICATIONS !== 'off' && notificationsSupported(),
        autostart: options.autostart ?? createAutostart(false),
        suggestions: () => cloudFolders(),
        openFolder: (path) => openFolder(path),
        errorLog: logFile,
        windowed: options.windowed,
        quit,
        installer,
        uninstaller: options.uninstaller,
        restart,
        updates: createUpdateChecker({
          settings: services.settings,
          current: VERSION,
          repo: REPOSITORY,
          enabledByDefault: packaged,
          installable: installer?.supported ?? false,
          fetch: globalThis.fetch,
          now: services.now,
        }),
        runner,
      });
  const app = createApp({ db, services, desktop: () => desktop, staticDir: webDir, dbFile: dataFile, runner });

  const release = () => {
    db.close();
    if (demoDir) rmSync(demoDir, { recursive: true, force: true, maxRetries: 5 });
  };

  const server = createServer(app);
  try {
    await new Promise<void>((done, fail) => {
      server.once('error', fail);
      server.listen(port, HOST, () => {
        server.off('error', fail);
        done();
      });
    });
  } catch (error) {
    await runner.dispose();
    release();
    throw error;
  }

  const stopTasks = desktop.start();
  let closing: Promise<void> | null = null;

  return {
    url,
    dataFile,
    built: existsSync(resolve(webDir, 'index.html')),
    keepRunning: () => desktop.keepRunning(),
    /** Un second appel attend le premier : la base n'est fermée qu'une fois. */
    shutdown() {
      closing ??= (async () => {
        stopTasks();
        await runner.dispose();
        await new Promise<void>((done) => {
          server.close(() => done());
          server.closeAllConnections();
        });
        release();
      })();
      return closing;
    },
  };
}

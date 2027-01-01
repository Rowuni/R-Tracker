import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createApp } from './app';
import { createAuth } from './auth';
import { createAutostart, type Autostart } from './autostart';
import { openFolder } from './browser';
import { adoptLegacyDatabase, databaseFile, isDefaultDatabase } from './config';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createDesktop, inertDesktop, type Installer, type Uninstaller } from './desktop';
import { captureErrors, ERROR_LOG_NAME } from './error-log';
import { PRIVATE_FOLDER, restrict } from './permissions';
import { cloudFolders } from './folders';
import { createSystemNotifier, notificationsSupported, type SendNotification } from './notify';
import { createSettingsRepo } from './repos/settings-repo';
import { createServices } from './services';
import { createExperimental } from './services/experimental';
import { createUpdateChecker } from './services/updates';
import { REPOSITORY, VERSION } from './version';

export const DEFAULT_PORT = 18742;
const HOST = '127.0.0.1';
/** « localhost » mène aussi à ::1 : sans l'occuper, un autre programme y recevrait les jetons. */
const HOST_V6 = '::1';
/** Ordinateur sans IPv6 : personne ne peut y écouter. */
const NO_IPV6 = new Set(['EADDRNOTAVAIL', 'EAFNOSUPPORT']);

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
  show?: (path: string) => void;
  /** Jeton de la fenêtre de l'application (et des tests) ; tiré au hasard sinon. */
  apiToken?: string;
  /** Rend caducs les jetons des navigateurs reliés (npm run serve -- --disconnect). */
  disconnect?: boolean;
}

export interface RunningServer {
  url: string;
  dataFile: string;
  /** L'interface est servie : dist/ a été construit. */
  built: boolean;
  /** Lien à usage unique qui ouvre l'interface dans un navigateur. */
  signInLink(base?: string): string;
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

/** Après « # », que le navigateur n'envoie à aucun serveur. */
const linkTo = (base: string, code: string) => `${base}/#code=${code}`;

/**
 * Lien vers un R-Tracker déjà lancé sur les mêmes données, ou null. Celui qui répond doit d'abord
 * prouver qu'il connaît le secret de la base : un programme qui occupe le port ne reçoit rien.
 */
export async function signInLinkFor(base: string, dataFile: string): Promise<string | null> {
  const db = openDatabase(dataFile);
  try {
    const auth = createAuth({ settings: createSettingsRepo(db) });
    const nonce = randomBytes(24).toString('base64url');
    const res = await fetch(`${base}/api/health?nonce=${nonce}`, { signal: AbortSignal.timeout(1500) });
    const { data } = (await res.json()) as { data?: { proof?: string } };
    return data?.proof === auth.proof(nonce) ? linkTo(base, auth.signInCode()) : null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => {
      server.off('error', fail);
      done();
    });
  });
}

function close(server: Server): Promise<void> {
  return new Promise((done) => {
    server.close(() => done());
    server.closeAllConnections();
  });
}

/** Les deux adresses de « localhost », ou aucune. */
async function listenLocally(handler: Parameters<typeof createServer>[1], port: number): Promise<Server[]> {
  const v4 = createServer(handler);
  await listen(v4, port, HOST);
  const v6 = createServer(handler);
  try {
    await listen(v6, port, HOST_V6);
  } catch (error) {
    if (NO_IPV6.has((error as NodeJS.ErrnoException).code ?? '')) return [v4];
    await close(v4);
    throw error;
  }
  return [v4, v6];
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
  if (realData && isDefaultDatabase(dataFile)) restrict(dirname(dataFile), PRIVATE_FOLDER);
  const services = createServices({ db });
  if (demoDir) services.backup.restore(demoBackup(new Date()));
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
        show: options.show,
        installer,
        uninstaller: options.uninstaller,
        restart,
        experimental: createExperimental({ settings: services.settings, current: VERSION, repo: REPOSITORY, installable: installer?.supported ?? false, fetch: globalThis.fetch }),
        updates: createUpdateChecker({
          settings: services.settings,
          current: VERSION,
          repo: REPOSITORY,
          enabledByDefault: packaged,
          installable: installer?.supported ?? false,
          fetch: globalThis.fetch,
          now: services.now,
        }),
      });
  const auth = createAuth({ settings: services.settings, appToken: options.apiToken, now: services.now });
  if (options.disconnect) auth.disconnectBrowsers();
  const app = createApp({ db, services, desktop: () => desktop, staticDir: webDir, dbFile: dataFile, apiToken: auth.appToken, windowOnly: options.windowed });

  const release = () => {
    db.close();
    if (demoDir) rmSync(demoDir, { recursive: true, force: true, maxRetries: 5 });
  };

  let servers: Server[];
  try {
    servers = await listenLocally(app, port);
  } catch (error) {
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
    signInLink: (base = url) => linkTo(base, auth.signInCode()),
    /** Un second appel attend le premier : la base n'est fermée qu'une fois. */
    shutdown() {
      closing ??= (async () => {
        stopTasks();
        await Promise.all(servers.map(close));
        release();
      })();
      return closing;
    },
  };
}

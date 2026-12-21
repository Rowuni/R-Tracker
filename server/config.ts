import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { McpLaunch } from '../shared/assistant';

/** Fixé par scripts/build-desktop.mjs : vrai seulement dans l'application installée. */
declare const STAGE_PACKAGED: boolean | undefined;

export const PACKAGED: boolean = typeof STAGE_PACKAGED !== 'undefined' && STAGE_PACKAGED;

export const ROOT = resolve(import.meta.dirname, '..');

export function userDataDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (env.STAGE_DATA_DIR) return resolve(env.STAGE_DATA_DIR);
  if (platform === 'win32') return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'R-Tracker');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'R-Tracker');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'r-tracker');
}

const DEFAULT_DATABASE = PACKAGED ? join(userDataDir(), 'r-tracker.db') : resolve(ROOT, 'data', 'r-tracker.db');

/** Faux avec STAGE_DB : le dossier est alors celui de la personne, ses droits ne sont pas touchés. */
export const isDefaultDatabase = (file: string): boolean => file === DEFAULT_DATABASE;

/** Noms d'avant le renommage en R-Tracker, du plus récent au plus ancien. */
const LEGACY_DATABASES = PACKAGED ? [] : ['stage-tracker.db', 'stage.db'].map((name) => resolve(ROOT, 'data', name));

export function adoptLegacyDatabase(file: string, legacy: readonly string[] = file === DEFAULT_DATABASE ? LEGACY_DATABASES : []): string | null {
  if (file === ':memory:' || existsSync(file)) return null;
  const old = legacy.find((candidate) => existsSync(candidate));
  if (!old) return null;
  mkdirSync(dirname(file), { recursive: true });
  // Le fichier principal en dernier : une reprise interrompue recommence au démarrage suivant.
  for (const suffix of ['-wal', '-shm', '']) {
    if (existsSync(old + suffix)) renameSync(old + suffix, file + suffix);
  }
  return old;
}

/** L'application et le serveur MCP doivent ouvrir le même fichier. */
export function databaseFile(env: NodeJS.ProcessEnv = process.env): string {
  if (env.STAGE_DB === ':memory:') return env.STAGE_DB;
  return env.STAGE_DB ? resolve(env.STAGE_DB) : DEFAULT_DATABASE;
}

export interface Runtime {
  execPath: string;
  /** Lancé par Electron : ses sous-processus Node demandent ELECTRON_RUN_AS_NODE. */
  electron: boolean;
  packaged: boolean;
  /** Dossier de main.cjs et mcp.cjs dans l'application installée. */
  appDir: string;
}

/** L'AppImage est montée dans un dossier différent à chaque lancement : le serveur MCP est recopié ici. */
export function appImageMcpDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  return join(userDataDir(env, platform), 'mcp');
}

export interface RuntimeSource {
  env: NodeJS.ProcessEnv;
  execPath: string;
  dirname: string;
  electron: boolean;
  packaged: boolean;
  platform: NodeJS.Platform;
}

/**
 * Le code installé est dans app.asar, dont Electron vérifie l'intégrité. resources/app ne garde que
 * des relais (scripts/build-desktop.mjs) : le chemin copié dans les configurations MCP ne change pas.
 */
const relayDir = (dir: string): string => (basename(dir) === 'app.asar' ? join(dirname(dir), 'app') : dir);

/** Sous AppImage, les IA lancent le fichier .AppImage, seul chemin stable. */
export function currentRuntime({ env, execPath, dirname: dir, electron, packaged, platform }: RuntimeSource): Runtime {
  const appImage = packaged ? env.APPIMAGE : undefined;
  return {
    execPath: appImage ?? execPath,
    electron,
    packaged,
    appDir: appImage ? appImageMcpDir(env, platform) : relayDir(dir),
  };
}

const CURRENT_RUNTIME: Runtime = currentRuntime({
  env: process.env,
  execPath: process.execPath,
  dirname: import.meta.dirname,
  electron: process.versions.electron !== undefined,
  packaged: PACKAGED,
  platform: process.platform,
});

/** Un script de l'application installée (mcp.cjs, cleanup.cjs), lancé avec son propre moteur Node. */
export function helperLaunch(script: string, runtime: Runtime = CURRENT_RUNTIME): McpLaunch {
  return {
    command: runtime.execPath,
    args: [join(runtime.appDir, script)],
    env: runtime.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
  };
}

export function mcpLaunch(file: string, runtime: Runtime = CURRENT_RUNTIME): McpLaunch {
  return {
    command: runtime.execPath,
    args: [runtime.packaged ? join(runtime.appDir, 'mcp.cjs') : resolve(ROOT, 'bin', 'mcp.mjs')],
    env: {
      ...(runtime.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
      ...(file === DEFAULT_DATABASE ? {} : { STAGE_DB: file }),
    },
  };
}

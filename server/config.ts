import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { isSea } from 'node:sea';
import type { McpLaunch } from '../shared/assistant';

export const PACKAGED = isSea();

export const ROOT = resolve(import.meta.dirname, '..');

export function userDataDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (env.STAGE_DATA_DIR) return resolve(env.STAGE_DATA_DIR);
  if (platform === 'win32') return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'R-Tracker');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'R-Tracker');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'r-tracker');
}

const DEFAULT_DATABASE = PACKAGED ? join(userDataDir(), 'r-tracker.db') : resolve(ROOT, 'data', 'r-tracker.db');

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

export function mcpLaunch(file: string): McpLaunch {
  return {
    command: process.execPath,
    args: PACKAGED ? ['--mcp'] : [resolve(ROOT, 'bin', 'mcp.mjs')],
    env: file === DEFAULT_DATABASE ? {} : { STAGE_DB: file },
  };
}

import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import type { FolderSuggestion } from '../shared/system';

export interface FolderEnv {
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  home: string;
  exists: (path: string) => boolean;
  list: (path: string) => string[];
}

const SUBFOLDER = 'R-Tracker';

function safeList(path: string): string[] {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}

const DEFAULT_ENV: FolderEnv = { env: process.env, platform: process.platform, home: homedir(), exists: existsSync, list: safeList };

/** Règles de chemin de la plateforme visée, et non de celle qui exécute le code (les tests simulent les autres). */
const joinFor = (platform: NodeJS.Platform): typeof posix.join => (platform === 'win32' ? win32.join : posix.join);

/** Google Drive range les fichiers dans « My Drive » (ou sa traduction). */
function googleDriveRoot(base: string, { exists, platform }: FolderEnv): string | null {
  const join = joinFor(platform);
  for (const name of ['My Drive', 'Mon Drive', 'Mi unidad', 'Meine Ablage']) {
    if (exists(join(base, name))) return join(base, name);
  }
  return null;
}

/**
 * Dossiers synchronisés détectés sur cet ordinateur : y ranger les sauvegardes les met à l'abri d'une panne
 * et les rend disponibles sur un autre ordinateur.
 */
export function cloudFolders(over: Partial<FolderEnv> = {}): FolderSuggestion[] {
  const fx = { ...DEFAULT_ENV, ...over };
  const { env, platform, home, exists, list } = fx;
  const join = joinFor(platform);
  const found: FolderSuggestion[] = [];
  const add = (label: string, base: string | null | undefined) => {
    if (!base || !exists(base)) return;
    const path = join(base, SUBFOLDER);
    if (!found.some((f) => f.path === path)) found.push({ label, path });
  };

  if (platform === 'win32') {
    add('OneDrive', env.OneDriveCommercial);
    add('OneDrive', env.OneDriveConsumer);
    add('OneDrive', env.OneDrive);
    add('Dropbox', join(home, 'Dropbox'));
    add('iCloud Drive', join(home, 'iCloudDrive'));
    for (const drive of ['G:', 'H:']) add('Google Drive', googleDriveRoot(`${drive}\\`, fx));
  } else if (platform === 'darwin') {
    add('iCloud Drive', join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'));
    const storage = join(home, 'Library', 'CloudStorage');
    for (const name of list(storage)) {
      const base = join(storage, name);
      if (name.startsWith('OneDrive')) add('OneDrive', base);
      else if (name.startsWith('GoogleDrive')) add('Google Drive', googleDriveRoot(base, fx));
      else if (name.startsWith('Dropbox')) add('Dropbox', base);
    }
    add('Dropbox', join(home, 'Dropbox'));
  } else {
    add('Dropbox', join(home, 'Dropbox'));
    add('OneDrive', join(home, 'OneDrive'));
    add('Nextcloud', join(home, 'Nextcloud'));
  }
  return found;
}

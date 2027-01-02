// Fichiers de copie dans un dossier, qui peut être partagé : les lister, les lire et les écrire.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Backup } from '../../shared/schema';
import { copyOriginSchema, type BackupFile, type CopyOrigin } from '../../shared/system';
import { RuleError } from '../errors';
import { PRIVATE_FILE, PRIVATE_FOLDER } from '../permissions';

/** Au-delà, un fichier déposé dans le dossier partagé bloquerait l'application. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Datée plus loin dans le futur : horloge déréglée, copie ignorée. */
const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60_000;
/** Écrit puis supprimé à chaque essai du dossier de sauvegarde. */
export const WRITE_TEST = '.r-tracker-write-test';

/** Suffixée par l'ordinateur : deux ordinateurs n'écrasent pas leurs copies. */
const FILE_RE = /^r-tracker-\d{4}-\d{2}-\d{2}(_\d{2}-\d{2})?(?:\.([0-9a-f]{6}))?\.json$/;

/** Fichier de copie de R-Tracker, de n'importe quel ordinateur : reconnu à son nom, jamais à son dossier. */
export const isBackupFileName = (name: string): boolean => FILE_RE.test(name);
export const deviceOf = (name: string): string | null => FILE_RE.exec(name)?.[2] ?? null;
export const isSnapshot = (name: string): boolean => FILE_RE.exec(name)?.[1] !== undefined;

export type ListedFile = Omit<BackupFile, 'applications' | 'device'>;

export interface FileInfo {
  stamp: string;
  applications: number | null;
  fingerprint: string | null;
  /** Plus sûre que la date du fichier, qu'un service de synchronisation peut changer. */
  exportedAt: string | null;
  origin: CopyOrigin | null;
}

/** Ignore la date d'export, l'ordinateur, la recherche ouverte, et l'absence de CV, que les anciennes sauvegardes ne notaient pas. */
export function fingerprint(backup: object): string {
  const { exportedAt: _e, device: _d, activeSearch: _a, profile: _p, cvs, ...rest } = backup as Record<string, unknown>;
  const content = Array.isArray(cvs) && cvs.length > 0 ? { ...rest, cvs } : rest;
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

function readRaw(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const unwritable = () => new RuleError('Impossible d’écrire dans ce dossier. Vérifiez le chemin et vos droits d’accès.');

export function ensureFolder(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true, mode: PRIVATE_FOLDER });
  } catch {
    throw unwritable();
  }
}

export function ensureWritable(dir: string): void {
  ensureFolder(dir);
  try {
    const probe = join(dir, WRITE_TEST);
    writeFileSync(probe, '');
    unlinkSync(probe);
  } catch {
    throw unwritable();
  }
}

/** Seuls les fichiers de l'application sont touchés : le dossier peut être partagé. */
export function createBackupFiles({ now, maxFileBytes = MAX_FILE_BYTES }: { now: () => Date; maxFileBytes?: number }) {
  /** Contenu déjà lu, par chemin : relu seulement si le fichier a changé. */
  const known = new Map<string, FileInfo>();

  function exportDate(value: unknown): string | null {
    const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
    if (!Number.isFinite(time) || time > now().getTime() + MAX_CLOCK_AHEAD_MS) return null;
    return new Date(time).toISOString();
  }

  function describe(raw: Record<string, unknown> | null, stamp = ''): FileInfo {
    const origin = copyOriginSchema.safeParse(raw?.device);
    return {
      stamp,
      applications: Array.isArray(raw?.applications) ? raw.applications.length : null,
      fingerprint: raw === null ? null : fingerprint(raw),
      exportedAt: exportDate(raw?.exportedAt),
      origin: origin.success ? origin.data : null,
    };
  }

  const read = (dir: string, file: ListedFile) => (file.size > maxFileBytes ? null : readRaw(join(dir, file.name)));

  return {
    exportDate,
    describe,
    read,

    /** Les plus récentes d'abord. Un fichier élagué entre-temps par l'autre ordinateur est ignoré. */
    list(dir: string): ListedFile[] {
      let names: string[];
      try {
        names = readdirSync(dir).filter(isBackupFileName);
      } catch {
        return [];
      }
      const listed = names.flatMap((name) => {
        try {
          const { mtime, size } = statSync(join(dir, name));
          return [{ name, savedAt: mtime.toISOString(), size }];
        } catch {
          return [];
        }
      });
      const paths = new Set(listed.map((file) => join(dir, file.name)));
      for (const path of known.keys()) if (path.startsWith(join(dir, 'r-tracker-')) && !paths.has(path)) known.delete(path);
      return listed.sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.name.localeCompare(a.name));
    },

    inspect(dir: string, file: ListedFile): FileInfo {
      const path = join(dir, file.name);
      const stamp = `${file.savedAt}:${file.size}`;
      const cached = known.get(path);
      if (cached?.stamp === stamp) return cached;
      const info = describe(read(dir, file), stamp);
      known.set(path, info);
      return info;
    },

    /** Fichier temporaire d'abord : une copie interrompue n'écrase pas la précédente. */
    write(dir: string, name: string, content: Backup, origin: CopyOrigin): BackupFile {
      mkdirSync(dir, { recursive: true, mode: PRIVATE_FOLDER });
      const path = join(dir, name);
      const temp = `${path}.tmp`;
      writeFileSync(temp, JSON.stringify({ ...content, device: origin }, null, 2), { mode: PRIVATE_FILE });
      renameSync(temp, path);
      const { mtime, size } = statSync(path);
      const file = { name, savedAt: mtime.toISOString(), size, applications: content.applications.length, device: null };
      known.set(path, {
        stamp: `${file.savedAt}:${size}`,
        applications: file.applications,
        fingerprint: fingerprint(content),
        exportedAt: content.exportedAt,
        origin,
      });
      return file;
    },

    remove(dir: string, name: string): void {
      const path = join(dir, name);
      rmSync(path, { force: true });
      known.delete(path);
    },
  };
}

export type BackupFiles = ReturnType<typeof createBackupFiles>;

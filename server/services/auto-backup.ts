import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';
import { toLocalISODateTime } from '../../shared/dates';
import { backupSchema, type Backup, type RestoreResult } from '../../shared/schema';
import {
  DEFAULT_AUTO_BACKUP,
  autoBackupConfigSchema,
  copyOriginSchema,
  type AutoBackupConfig,
  type AutoBackupStatus,
  type AutoBackupUpdate,
  type BackupFile,
  type CopyOrigin,
  type FolderSuggestion,
  type SyncOffer,
} from '../../shared/system';
import { HttpError, NotFoundError, RuleError } from '../errors';
import { PRIVATE_FILE, PRIVATE_FOLDER, restrict } from '../permissions';
import type { SettingsRepo } from '../repos/settings-repo';
import type { BackupService } from './backup-service';
import { isNetworkPath } from './network-path';

const CONFIG_KEY = 'autoBackup';
const SYNC_KEY = 'sync';
/** Au-delà, un fichier déposé dans le dossier partagé bloquerait l'application. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Datée plus loin dans le futur : horloge déréglée, copie ignorée. */
const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60_000;

/** Suffixée par l'ordinateur : deux ordinateurs n'écrasent pas leurs copies. */
const FILE_RE = /^r-tracker-\d{4}-\d{2}-\d{2}(_\d{2}-\d{2})?(?:\.([0-9a-f]{6}))?\.json$/;

/** Fichier de copie de R-Tracker, de n'importe quel ordinateur : reconnu à son nom, jamais à son dossier. */
export const isBackupFileName = (name: string): boolean => FILE_RE.test(name);

const deviceOf = (name: string): string | null => FILE_RE.exec(name)?.[2] ?? null;
const isSnapshot = (name: string): boolean => FILE_RE.exec(name)?.[1] !== undefined;

const syncStateSchema = z.object({
  device: z.string().regex(/^[0-9a-f]{6}$/),
  base: z.string().nullable(),
  /** Une date par ordinateur : une horloge déréglée ailleurs ne cache rien. */
  seen: z.preprocess((value) => (typeof value === 'object' && value !== null ? value : {}), z.record(z.string(), z.string())),
});
type SyncState = z.infer<typeof syncStateSchema>;

export interface AutoBackupDeps {
  backup: BackupService;
  settings: SettingsRepo;
  defaultDir: string | null;
  now: () => Date;
  suggestions?: () => FolderSuggestion[];
  deviceName?: () => string;
  maxFileBytes?: number;
  isNetwork?: (path: string) => boolean;
}

/** Ignore la date d'export, l'ordinateur et la recherche ouverte. */
function fingerprint(backup: object): string {
  const { exportedAt: _e, device: _d, activeSearch: _a, profile: _p, ...content } = backup as Record<string, unknown>;
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

type Listed = Omit<BackupFile, 'applications' | 'device'>;

interface FileInfo {
  stamp: string;
  applications: number | null;
  fingerprint: string | null;
  /** Plus sûre que la date du fichier, qu'un service de synchronisation peut changer. */
  exportedAt: string | null;
  origin: CopyOrigin | null;
}

function readRaw(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function ensureFolder(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true, mode: PRIVATE_FOLDER });
  } catch {
    throw new RuleError('Impossible d’écrire dans ce dossier. Vérifiez le chemin et vos droits d’accès.');
  }
}

function ensureWritable(dir: string): void {
  ensureFolder(dir);
  try {
    const probe = join(dir, '.r-tracker-write-test');
    writeFileSync(probe, '');
    unlinkSync(probe);
  } catch {
    throw new RuleError('Impossible d’écrire dans ce dossier. Vérifiez le chemin et vos droits d’accès.');
  }
}

/** Seuls les fichiers de l'application sont touchés : le dossier peut être partagé. */
export function createAutoBackup({
  backup, settings, defaultDir, now, suggestions = () => [], deviceName = hostname, maxFileBytes = MAX_FILE_BYTES, isNetwork = isNetworkPath,
}: AutoBackupDeps) {
  let lastError: string | null = null;
  const known = new Map<string, FileInfo>();

  const config = (): AutoBackupConfig => settings.local(CONFIG_KEY, autoBackupConfigSchema, DEFAULT_AUTO_BACKUP);
  const folder = (): string | null => config().dir ?? defaultDir;

  function sync(): SyncState {
    const state = settings.local<SyncState | null>(SYNC_KEY, syncStateSchema, null);
    if (state) return state;
    const created = { device: randomBytes(3).toString('hex'), base: null, seen: {} };
    settings.setLocal(SYNC_KEY, created);
    return created;
  }
  const updateSync = (patch: Partial<SyncState>) => settings.setLocal(SYNC_KEY, { ...sync(), ...patch });
  /** Copie de cet ordinateur, ou d'une version qui ne le notait pas. */
  const isOwn = (name: string, device = sync().device) => [null, device].includes(deviceOf(name));

  function markSeen(origin: CopyOrigin, exportedAt: string): void {
    const { seen } = sync();
    const previous = seen[origin.id];
    if (previous === undefined || exportedAt > previous) updateSync({ seen: { ...seen, [origin.id]: exportedAt } });
  }

  function exportDate(value: unknown): string | null {
    const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
    if (!Number.isFinite(time) || time > now().getTime() + MAX_CLOCK_AHEAD_MS) return null;
    return new Date(time).toISOString();
  }

  /** Un fichier élagué entre-temps par l'autre ordinateur est ignoré. */
  function files(dir: string): Listed[] {
    let names: string[];
    try {
      names = readdirSync(dir).filter((name) => FILE_RE.test(name));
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
  }

  function describe(raw: Record<string, unknown> | null, stamp: string): FileInfo {
    const origin = copyOriginSchema.safeParse(raw?.device);
    return {
      stamp,
      applications: Array.isArray(raw?.applications) ? raw.applications.length : null,
      fingerprint: raw === null ? null : fingerprint(raw),
      exportedAt: exportDate(raw?.exportedAt),
      origin: origin.success ? origin.data : null,
    };
  }

  const read = (dir: string, file: Listed) => (file.size > maxFileBytes ? null : readRaw(join(dir, file.name)));

  function inspect(dir: string, file: Listed): FileInfo {
    const path = join(dir, file.name);
    const stamp = `${file.savedAt}:${file.size}`;
    const cached = known.get(path);
    if (cached?.stamp === stamp) return cached;
    const info = describe(read(dir, file), stamp);
    known.set(path, info);
    return info;
  }

  /** Comparé à ses propres copies, sinon il écraserait les données de l'autre. */
  function changedSince(dir: string, current: Backup): boolean {
    const device = sync().device;
    const latest = files(dir).find((file) => isOwn(file.name, device));
    if (!latest) return current.applications.length > 0;
    const saved = inspect(dir, latest).fingerprint;
    return saved === null || saved !== fingerprint(current);
  }

  /** N'élague que ses copies, et garde la dernière du jour, proposée aux autres. */
  function prune(dir: string): void {
    const device = sync().device;
    const own = files(dir).filter((file) => isOwn(file.name, device));
    const newestDay = own.find((file) => !isSnapshot(file.name));
    for (const old of own.slice(config().keep)) {
      if (old === newestDay) continue;
      const path = join(dir, old.name);
      rmSync(path, { force: true });
      known.delete(path);
    }
  }

  /** Fichier temporaire d'abord : une copie interrompue n'écrase pas la précédente. */
  function write(dir: string, name: string, content: Backup): BackupFile {
    mkdirSync(dir, { recursive: true, mode: PRIVATE_FOLDER });
    const path = join(dir, name);
    const temp = `${path}.tmp`;
    const { device, base } = sync();
    const origin: CopyOrigin = { id: device, name: deviceName(), basedOn: base };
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
    prune(dir);
    return file;
  }

  function fileName(snapshot: boolean): string {
    const stamp = toLocalISODateTime(now()); // AAAA-MM-JJTHH:mm
    const day = snapshot ? stamp.replace('T', '_').replace(':', '-') : stamp.slice(0, 10);
    return `r-tracker-${day}.${sync().device}.json`;
  }

  function save(snapshot: boolean): BackupFile | null {
    const dir = folder();
    if (dir === null || settings.sampleData()) return null;
    try {
      const current = backup.export();
      if (!changedSince(dir, current)) return null;
      const file = write(dir, fileName(snapshot), current);
      lastError = null;
      return file;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      return null;
    }
  }

  function status(): AutoBackupStatus {
    const dir = folder();
    const device = sync().device;
    const list = dir === null ? [] : files(dir).map((file) => {
      const info = inspect(dir, file);
      const other = info.origin !== null && info.origin.id !== device;
      return { ...file, applications: info.applications, device: other ? (info.origin?.name ?? null) : null };
    });
    return {
      ...config(),
      folder: dir,
      defaultFolder: defaultDir,
      files: list,
      lastError,
      suggestions: suggestions(),
    };
  }

  /** Ignore les copies de sécurité (état dépassé) et les reprises sans changement. */
  function latestElsewhere(dir: string): { name: string; info: FileInfo & { origin: CopyOrigin; exportedAt: string } } | null {
    const { device, base, seen } = sync();
    let latest: ReturnType<typeof latestElsewhere> = null;
    for (const file of files(dir)) {
      if (isSnapshot(file.name) || isOwn(file.name, device)) continue;
      const info = inspect(dir, file);
      const { origin, exportedAt, fingerprint: content } = info;
      if (origin === null || origin.id === device || exportedAt === null || content === null) continue;
      if (content === origin.basedOn || content === base) continue;
      const previous = seen[origin.id];
      if (previous !== undefined && exportedAt <= previous) continue;
      if (!latest || exportedAt > latest.info.exportedAt) latest = { name: file.name, info: { ...info, origin, exportedAt } };
    }
    return latest;
  }

  /** Conflit : les données d'ici ont changé et l'autre ordinateur n'en partait pas. */
  function offer(): SyncOffer | null {
    const dir = folder();
    if (dir === null || !config().enabled) return null;
    const latest = latestElsewhere(dir);
    if (latest === null) return null;
    const current = backup.export();
    const mine = fingerprint(current);
    if (latest.info.fingerprint === mine) return null;
    const changedHere = !settings.sampleData() && current.applications.length > 0 && mine !== sync().base;
    return {
      name: latest.name,
      device: latest.info.origin.name,
      savedAt: latest.info.exportedAt,
      applications: latest.info.applications ?? 0,
      conflict: changedHere && latest.info.origin.basedOn !== mine,
    };
  }

  return {
    status,
    offer,

    /** Dossier des copies : celui que l'utilisateur a choisi, sinon celui des données. */
    folder,

    /** Chemins des copies de cet ordinateur dans le dossier : celles d'un autre ordinateur ne lui appartiennent pas. */
    ownFiles(): string[] {
      const dir = folder();
      return dir === null ? [] : files(dir).filter((file) => isOwn(file.name)).map((file) => join(dir, file.name));
    },

    /** Copies écrites par une version précédente. Le dossier choisi par la personne garde ses droits. */
    restrictExisting(): void {
      if (defaultDir !== null) restrict(defaultDir, PRIVATE_FOLDER);
      for (const path of this.ownFiles()) restrict(path);
    },

    /** `savedAt` est la version vue : réécrite depuis, elle reste proposée. */
    dismiss(name: string, savedAt?: string): void {
      const dir = folder();
      const file = dir === null ? undefined : files(dir).find((f) => f.name === name);
      const { origin, exportedAt } = dir !== null && file ? inspect(dir, file) : { origin: null, exportedAt: null };
      if (origin === null || exportedAt === null) throw new NotFoundError('Sauvegarde introuvable');
      const shown = exportDate(savedAt);
      markSeen(origin, shown !== null && shown < exportedAt ? shown : exportedAt);
    },

    configure({ allowNetwork = false, ...patch }: AutoBackupUpdate): AutoBackupStatus {
      const current = config();
      const next = autoBackupConfigSchema.parse({ ...current, ...patch });
      if (next.dir !== null) {
        if (!isAbsolute(next.dir)) throw new RuleError('Indiquez le chemin complet du dossier.');
        next.dir = resolve(next.dir);
        // Avant tout accès : se connecter au partage transmet déjà l'identité de la personne.
        if (next.dir !== current.dir && !allowNetwork && isNetwork(next.dir)) {
          throw new HttpError(428, 'Ce dossier est sur le réseau : toutes vos données y seraient copiées à chaque sauvegarde. Confirmez pour l’utiliser.');
        }
        ensureWritable(next.dir);
      }
      settings.setLocal(CONFIG_KEY, next);
      lastError = null;
      const dir = folder();
      if (next.enabled && dir !== null) {
        save(false);
        try {
          prune(dir);
        } catch {
          // la prochaine copie fera le ménage
        }
      }
      return status();
    },

    run(): BackupFile | null {
      return config().enabled ? save(false) : null;
    },

    saveNow(): { file: BackupFile | null; unchanged: boolean } {
      const dir = folder();
      if (dir === null) throw new RuleError('Choisissez d’abord un dossier de sauvegarde.');
      if (settings.sampleData()) throw new RuleError('Les données d’exemple ne sont pas sauvegardées.');
      ensureWritable(dir);
      const file = save(false);
      if (lastError) throw new RuleError('La sauvegarde a échoué. Vérifiez le dossier choisi.');
      return { file, unchanged: file === null };
    },

    /** Avant une version expérimentale : écrite même sans changement, à un nom que la copie du jour n'écrase pas. */
    safetyCopy(): void {
      const dir = folder();
      if (dir === null || settings.sampleData()) return;
      ensureWritable(dir);
      try {
        write(dir, fileName(true), backup.export());
      } catch {
        throw new RuleError('La sauvegarde a échoué. Vérifiez le dossier choisi.');
      }
    },

    snapshot(): BackupFile | null {
      return config().enabled ? save(true) : null;
    },

    restoreFile(name: string): RestoreResult {
      const dir = folder();
      const file = dir === null || !FILE_RE.test(name) ? undefined : files(dir).find((f) => f.name === name);
      // Lue une seule fois : origine et date correspondent à ce qui est restauré.
      const raw = dir !== null && file ? read(dir, file) : null;
      const content = backupSchema.safeParse(raw);
      if (!file || !content.success) throw new NotFoundError('Sauvegarde introuvable');
      const { origin, exportedAt } = describe(raw, '');
      save(true);
      const result = backup.restore(content.data);
      if (origin && origin.id !== sync().device && exportedAt) {
        updateSync({ base: fingerprint(backup.export()) });
        markSeen(origin, exportedAt);
      }
      return result;
    },
  };
}

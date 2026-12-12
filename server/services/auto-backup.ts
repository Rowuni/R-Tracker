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
  type BackupFile,
  type CopyOrigin,
  type FolderSuggestion,
  type SyncOffer,
} from '../../shared/system';
import { NotFoundError, RuleError } from '../errors';
import type { SettingsRepo } from '../repos/settings-repo';
import type { BackupService } from './backup-service';

const CONFIG_KEY = 'autoBackup';
const SYNC_KEY = 'sync';
/** Au-delà, une copie n'est pas lue : un fichier énorme déposé dans le dossier partagé bloquerait l'application. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Une copie datée de plus loin dans le futur vient d'une horloge déréglée : elle n'est pas proposée. */
const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60_000;

/**
 * Copie du jour (r-tracker-2026-12-09.a1b2c3.json) ou copie de sécurité datée à la minute (…_14-30.a1b2c3.json),
 * suivie de l'ordinateur qui l'a écrite : deux ordinateurs qui partagent le dossier n'écrasent pas leurs copies.
 * Les copies antérieures n'ont pas d'ordinateur.
 */
const FILE_RE = /^r-tracker-\d{4}-\d{2}-\d{2}(_\d{2}-\d{2})?(?:\.([0-9a-f]{6}))?\.json$/;

const deviceOf = (name: string): string | null => FILE_RE.exec(name)?.[2] ?? null;
const isSnapshot = (name: string): boolean => FILE_RE.exec(name)?.[1] !== undefined;

/** Ce que cet ordinateur sait de la synchronisation ; propre à lui, jamais sauvegardé. */
const syncStateSchema = z.object({
  device: z.string().regex(/^[0-9a-f]{6}$/),
  /** Empreinte des données juste après avoir repris une copie d'un autre ordinateur. */
  base: z.string().nullable(),
  /**
   * Par ordinateur, date de sa dernière copie reprise ou écartée : seules ses suivantes sont proposées. Chaque date
   * n'est comparée qu'à celles du même ordinateur, une horloge déréglée ailleurs ne cache donc rien.
   * (Une première version gardait une seule date pour tous : oubliée.)
   */
  seen: z.preprocess((value) => (typeof value === 'object' && value !== null ? value : {}), z.record(z.string(), z.string())),
});
type SyncState = z.infer<typeof syncStateSchema>;

export interface AutoBackupDeps {
  backup: BackupService;
  settings: SettingsRepo;
  /** Dossier utilisé tant qu'aucun n'est choisi ; null : pas de sauvegarde automatique sans choix explicite. */
  defaultDir: string | null;
  now: () => Date;
  suggestions?: () => FolderSuggestion[];
  /** Nom de l'ordinateur, montré sur l'autre quand il reprend ses données. */
  deviceName?: () => string;
  maxFileBytes?: number;
}

/**
 * Empreinte du contenu d'une sauvegarde. Ne comptent pas : la date d'export, l'ordinateur qui l'a écrite, ni la
 * recherche ouverte (et son profil, déjà parmi les recherches), qui est propre à chaque ordinateur.
 */
function fingerprint(backup: object): string {
  const { exportedAt: _e, device: _d, activeSearch: _a, profile: _p, ...content } = backup as Record<string, unknown>;
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

type Listed = Omit<BackupFile, 'applications' | 'device'>;

/** Ce qu'on retient d'une copie : une fois écrite, elle ne change plus (sauf remplacement, vu à sa date et sa taille). */
interface FileInfo {
  stamp: string;
  applications: number | null;
  fingerprint: string | null;
  /** Date d'export inscrite dans la copie : plus sûre que celle du fichier, qu'un service de synchronisation peut changer. */
  exportedAt: string | null;
  origin: CopyOrigin | null;
}

/** Fichier tel qu'écrit, sans validation : comparé octet pour octet à l'export actuel. */
function readRaw(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Le dossier existe, ou peut être créé. */
export function ensureFolder(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    throw new RuleError('Impossible d’écrire dans ce dossier. Vérifiez le chemin et vos droits d’accès.');
  }
}

/** Le dossier existe (ou peut être créé) et accepte l'écriture. */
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

/**
 * Sauvegardes automatiques : une copie par jour quand les données ont changé, une copie de sécurité avant
 * chaque remplacement ou suppression, et seulement les plus récentes. Seuls les fichiers de l'application
 * sont touchés dans le dossier : il peut être partagé (OneDrive, Dropbox…).
 */
export function createAutoBackup({
  backup, settings, defaultDir, now, suggestions = () => [], deviceName = hostname, maxFileBytes = MAX_FILE_BYTES,
}: AutoBackupDeps) {
  let lastError: string | null = null;
  /** Copies déjà lues, par chemin : l'affichage et la comparaison ne relisent pas des fichiers de plusieurs Mo. */
  const known = new Map<string, FileInfo>();

  const config = (): AutoBackupConfig => settings.local(CONFIG_KEY, autoBackupConfigSchema, DEFAULT_AUTO_BACKUP);
  const folder = (): string | null => config().dir ?? defaultDir;

  /** État de synchronisation ; l'identifiant de l'ordinateur est tiré au hasard la première fois. */
  function sync(): SyncState {
    const state = settings.local<SyncState | null>(SYNC_KEY, syncStateSchema, null);
    if (state) return state;
    const created = { device: randomBytes(3).toString('hex'), base: null, seen: {} };
    settings.setLocal(SYNC_KEY, created);
    return created;
  }
  const updateSync = (patch: Partial<SyncState>) => settings.setLocal(SYNC_KEY, { ...sync(), ...patch });
  /** Copie de cet ordinateur, ou d'une version qui ne notait pas l'ordinateur. */
  const isOwn = (name: string, device = sync().device) => [null, device].includes(deviceOf(name));

  /** Note la copie d'un autre ordinateur comme vue : ni elle ni ses plus anciennes ne seront proposées. */
  function markSeen(origin: CopyOrigin, exportedAt: string): void {
    const { seen } = sync();
    const previous = seen[origin.id];
    if (previous === undefined || exportedAt > previous) updateSync({ seen: { ...seen, [origin.id]: exportedAt } });
  }

  /** Date d'export lisible et plausible, ramenée au format ISO pour être comparée ; null sinon. */
  function exportDate(value: unknown): string | null {
    const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
    if (!Number.isFinite(time) || time > now().getTime() + MAX_CLOCK_AHEAD_MS) return null;
    return new Date(time).toISOString();
  }

  /**
   * Copies du dossier, la plus récente d'abord ; sans les lire, ce qui serait coûteux à chaque sauvegarde.
   * Un fichier disparu entre la liste et sa lecture (élagué par l'autre ordinateur) est simplement ignoré.
   */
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

  /** Ce que dit une copie lue (null si elle est illisible). */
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

  /** Copie lue d'un seul coup, si sa taille le permet. */
  const read = (dir: string, file: Listed) => (file.size > maxFileBytes ? null : readRaw(join(dir, file.name)));

  /** Nombre de candidatures et empreinte d'une copie, lus une seule fois. */
  function inspect(dir: string, file: Listed): FileInfo {
    const path = join(dir, file.name);
    const stamp = `${file.savedAt}:${file.size}`;
    const cached = known.get(path);
    if (cached?.stamp === stamp) return cached;
    const info = describe(read(dir, file), stamp);
    known.set(path, info);
    return info;
  }

  /**
   * Les données ont-elles changé depuis la dernière copie de cet ordinateur ? Pas depuis celle d'un autre : un
   * ordinateur resté inchangé réécrirait sinon ses anciennes données par-dessus les nouvelles de l'autre.
   */
  function changedSince(dir: string, current: Backup): boolean {
    const device = sync().device;
    const latest = files(dir).find((file) => isOwn(file.name, device));
    if (!latest) return current.applications.length > 0;
    const saved = inspect(dir, latest).fingerprint;
    return saved === null || saved !== fingerprint(current);
  }

  /**
   * Seules les copies de cet ordinateur sont élaguées : celles des autres sont à leur charge. La dernière copie du
   * jour reste toujours : c'est elle que les autres ordinateurs proposent de reprendre.
   */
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

  /** Écrit d'abord un fichier temporaire : une copie interrompue n'écrase jamais la précédente. */
  function write(dir: string, name: string, content: Backup): BackupFile {
    mkdirSync(dir, { recursive: true });
    const path = join(dir, name);
    const temp = `${path}.tmp`;
    const { device, base } = sync();
    const origin: CopyOrigin = { id: device, name: deviceName(), basedOn: base };
    writeFileSync(temp, JSON.stringify({ ...content, device: origin }, null, 2));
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

  /** Copie si utile ; les erreurs sont gardées pour l'interface au lieu d'interrompre l'application. */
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

  /**
   * Copie du jour la plus récente faite sur un autre ordinateur et pas encore vue (les copies de sécurité gardent un
   * état dépassé). Une copie qui ne fait que reprendre des données sans y rien changer n'apporte rien : écartée.
   */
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

  /**
   * Données plus récentes enregistrées sur un autre ordinateur, à proposer de reprendre. Il y a conflit quand les
   * données d'ici ont changé depuis la dernière reprise et que l'autre ordinateur ne partait pas de ces données-là.
   */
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

    /**
     * La copie proposée est écartée : seule une plus récente sera proposée. `savedAt` est la version vue : si l'autre
     * ordinateur a réécrit le fichier entre-temps, la nouvelle version reste proposée.
     */
    dismiss(name: string, savedAt?: string): void {
      const dir = folder();
      const file = dir === null ? undefined : files(dir).find((f) => f.name === name);
      const { origin, exportedAt } = dir !== null && file ? inspect(dir, file) : { origin: null, exportedAt: null };
      if (origin === null || exportedAt === null) throw new NotFoundError('Sauvegarde introuvable');
      const shown = exportDate(savedAt);
      markSeen(origin, shown !== null && shown < exportedAt ? shown : exportedAt);
    },

    configure(patch: Partial<AutoBackupConfig>): AutoBackupStatus {
      const next = autoBackupConfigSchema.parse({ ...config(), ...patch });
      if (next.dir !== null) {
        if (!isAbsolute(next.dir)) throw new RuleError('Indiquez le chemin complet du dossier.');
        next.dir = resolve(next.dir);
        ensureWritable(next.dir);
      }
      settings.setLocal(CONFIG_KEY, next);
      lastError = null;
      const dir = folder();
      if (next.enabled && dir !== null) {
        save(false);
        try {
          prune(dir); // le nombre de copies a pu baisser
        } catch {
          // dossier momentanément indisponible : la prochaine copie fera le ménage
        }
      }
      return status();
    },

    /** Copie du jour, appelée régulièrement : rien si désactivé ou si rien n'a changé. */
    run(): BackupFile | null {
      return config().enabled ? save(false) : null;
    },

    /** Bouton « Sauvegarder maintenant » : fonctionne même désactivé, signale les erreurs. */
    saveNow(): { file: BackupFile | null; unchanged: boolean } {
      const dir = folder();
      if (dir === null) throw new RuleError('Choisissez d’abord un dossier de sauvegarde.');
      if (settings.sampleData()) throw new RuleError('Les données d’exemple ne sont pas sauvegardées.');
      ensureWritable(dir);
      const file = save(false);
      if (lastError) throw new RuleError('La sauvegarde a échoué. Vérifiez le dossier choisi.');
      return { file, unchanged: file === null };
    },

    /** Copie de sécurité avant de remplacer ou d'effacer les données : elle ne sera pas écrasée dans la journée. */
    snapshot(): BackupFile | null {
      return config().enabled ? save(true) : null;
    },

    /** Restaure une copie du dossier, après une copie de sécurité de l'état actuel. */
    restoreFile(name: string): RestoreResult {
      const dir = folder();
      const file = dir === null || !FILE_RE.test(name) ? undefined : files(dir).find((f) => f.name === name);
      // Lue une seule fois : ce qui est restauré est exactement ce dont l'origine et la date sont lues.
      const raw = dir !== null && file ? read(dir, file) : null;
      const content = backupSchema.safeParse(raw);
      if (!file || !content.success) throw new NotFoundError('Sauvegarde introuvable');
      const { origin, exportedAt } = describe(raw, '');
      save(true);
      const result = backup.restore(content.data);
      // Reprise d'un autre ordinateur : les copies d'ici partent désormais de ces données, et lui le saura.
      if (origin && origin.id !== sync().device && exportedAt) {
        updateSync({ base: fingerprint(backup.export()) });
        markSeen(origin, exportedAt);
      }
      return result;
    },
  };
}

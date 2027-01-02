import { hostname } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { toLocalISODateTime } from '../../shared/dates';
import { backupSchema, type Backup, type RestoreResult } from '../../shared/schema';
import {
  DEFAULT_AUTO_BACKUP,
  autoBackupConfigSchema,
  type AutoBackupConfig,
  type AutoBackupStatus,
  type AutoBackupUpdate,
  type BackupFile,
  type FolderSuggestion,
  type SyncOffer,
} from '../../shared/system';
import { HttpError, NotFoundError, RuleError } from '../errors';
import { PRIVATE_FOLDER, restrict } from '../permissions';
import type { SettingsRepo } from '../repos/settings-repo';
import { createBackupFiles, ensureWritable, fingerprint, isBackupFileName, isSnapshot } from './backup-files';
import type { BackupService } from './backup-service';
import { createBackupSync } from './backup-sync';
import { isNetworkPath } from './network-path';

const CONFIG_KEY = 'autoBackup';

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

/** Rien à perdre : ni candidature, ni CV. */
const isEmpty = (backup: Backup): boolean => backup.applications.length === 0 && !backup.cvs?.length;

/** Quand copier, quelles copies garder et laquelle reprendre. */
export function createAutoBackup({
  backup, settings, defaultDir, now, suggestions = () => [], deviceName = hostname, maxFileBytes, isNetwork = isNetworkPath,
}: AutoBackupDeps) {
  let lastError: string | null = null;
  const files = createBackupFiles({ now, maxFileBytes });
  const sync = createBackupSync(settings, files);

  const config = (): AutoBackupConfig => settings.local(CONFIG_KEY, autoBackupConfigSchema, DEFAULT_AUTO_BACKUP);
  const folder = (): string | null => config().dir ?? defaultDir;

  /** Comparé à ses propres copies, sinon il écraserait les données de l'autre. */
  function changedSince(dir: string, current: Backup): boolean {
    const { device } = sync.state();
    const latest = files.list(dir).find((file) => sync.isOwn(file.name, device));
    if (!latest) return !isEmpty(current);
    const saved = files.inspect(dir, latest).fingerprint;
    return saved === null || saved !== fingerprint(current);
  }

  /** N'élague que ses copies, et garde la dernière du jour, proposée aux autres. */
  function prune(dir: string): void {
    const { device } = sync.state();
    const own = files.list(dir).filter((file) => sync.isOwn(file.name, device));
    const newestDay = own.find((file) => !isSnapshot(file.name));
    for (const old of own.slice(config().keep)) {
      if (old !== newestDay) files.remove(dir, old.name);
    }
  }

  function fileName(snapshot: boolean): string {
    const stamp = toLocalISODateTime(now()); // AAAA-MM-JJTHH:mm
    const day = snapshot ? stamp.replace('T', '_').replace(':', '-') : stamp.slice(0, 10);
    return `r-tracker-${day}.${sync.state().device}.json`;
  }

  function write(dir: string, snapshot: boolean, content: Backup): BackupFile {
    const { device, base } = sync.state();
    const file = files.write(dir, fileName(snapshot), content, { id: device, name: deviceName(), basedOn: base });
    prune(dir);
    return file;
  }

  function save(snapshot: boolean): BackupFile | null {
    const dir = folder();
    if (dir === null || settings.sampleData()) return null;
    try {
      const current = backup.export();
      if (!changedSince(dir, current)) return null;
      const file = write(dir, snapshot, current);
      lastError = null;
      return file;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      return null;
    }
  }

  function status(): AutoBackupStatus {
    const dir = folder();
    const { device } = sync.state();
    const list = dir === null ? [] : files.list(dir).map((file) => {
      const info = files.inspect(dir, file);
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

  /** Conflit : les données d'ici ont changé et l'autre ordinateur n'en partait pas. */
  function offer(): SyncOffer | null {
    const dir = folder();
    if (dir === null || !config().enabled) return null;
    const latest = sync.latestElsewhere(dir);
    if (latest === null) return null;
    const current = backup.export();
    const mine = fingerprint(current);
    if (latest.info.fingerprint === mine) return null;
    const changedHere = !settings.sampleData() && !isEmpty(current) && mine !== sync.state().base;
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
      return dir === null ? [] : files.list(dir).filter((file) => sync.isOwn(file.name)).map((file) => join(dir, file.name));
    },

    /** Copies écrites par une version précédente. Le dossier choisi par la personne garde ses droits. */
    restrictExisting(): void {
      if (defaultDir !== null) restrict(defaultDir, PRIVATE_FOLDER);
      for (const path of this.ownFiles()) restrict(path);
    },

    /** `savedAt` est la version vue : réécrite depuis, elle reste proposée. */
    dismiss(name: string, savedAt?: string): void {
      const dir = folder();
      const file = dir === null ? undefined : files.list(dir).find((f) => f.name === name);
      const { origin, exportedAt } = dir !== null && file ? files.inspect(dir, file) : { origin: null, exportedAt: null };
      if (origin === null || exportedAt === null) throw new NotFoundError('Sauvegarde introuvable');
      const shown = files.exportDate(savedAt);
      sync.markSeen(origin, shown !== null && shown < exportedAt ? shown : exportedAt);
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
        write(dir, true, backup.export());
      } catch {
        throw new RuleError('La sauvegarde a échoué. Vérifiez le dossier choisi.');
      }
    },

    snapshot(): BackupFile | null {
      return config().enabled ? save(true) : null;
    },

    restoreFile(name: string): RestoreResult {
      const dir = folder();
      const file = dir === null || !isBackupFileName(name) ? undefined : files.list(dir).find((f) => f.name === name);
      // Lue une seule fois : origine et date correspondent à ce qui est restauré.
      const raw = dir !== null && file ? files.read(dir, file) : null;
      const content = backupSchema.safeParse(raw);
      if (!file || !content.success) throw new NotFoundError('Sauvegarde introuvable');
      const { origin, exportedAt } = files.describe(raw);
      save(true);
      const result = backup.restore(content.data);
      if (origin && origin.id !== sync.state().device && exportedAt) {
        sync.setBase(fingerprint(backup.export()));
        sync.markSeen(origin, exportedAt);
      }
      return result;
    },
  };
}

export type AutoBackup = ReturnType<typeof createAutoBackup>;

import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { DELETE_DATA_CONFIRMATION, type FolderSuggestion, type SystemStatus, type UninstallMethod, type UninstallRequest, type UninstallStarted, type UninstallStatus } from '../shared/system';
import { createAutostart, type Autostart } from './autostart';
import { RuleError } from './errors';
import type { SendNotification } from './notify';
import type { Services } from './services';
import { createAutoBackup, type AutoBackup } from './services/auto-backup';
import { ensureFolder } from './services/backup-files';
import { createExperimental, type Experimental } from './services/experimental';
import { createNotifier } from './services/notifier';
import { createUpdateChecker, type UpdateChecker } from './services/updates';
import { removalPlan, type RemovalPlan } from './uninstall';
import { REPOSITORY, VERSION } from './version';

export interface DesktopOptions {
  services: Services;
  dataFile: string;
  backupDir: string | null;
  url: string;
  packaged: boolean;
  send: SendNotification;
  notificationsSupported: boolean;
  autostart: Autostart;
  suggestions: () => FolderSuggestion[];
  openFolder: (path: string) => void;
  errorLog?: string | null;
  /** Application de bureau : la fenêtre peut se fermer sans arrêter R-Tracker. */
  windowed?: boolean;
  quit?: () => void;
  /** Application de bureau : ouvre sa fenêtre sur une page de l'interface. */
  show?: (path: string) => void;
  updates: UpdateChecker;
  experimental?: Experimental;
  installer?: Installer | null;
  restart?: () => void;
  uninstaller?: Uninstaller | null;
}

/** Télécharge et prépare une nouvelle version ; restart() l'installe. */
export interface Installer {
  supported: boolean;
  /** `tag` : étiquette d'une version expérimentale ; sans elle, la dernière version publiée. */
  install(version: string, tag?: string): Promise<{ version: string }>;
}

/** Retire R-Tracker de l'ordinateur : l'application de bureau l'arrête, supprime ce qui est demandé puis se retire. */
export interface Uninstaller {
  method: UninstallMethod;
  /** Commande à taper pour retirer le paquet (méthode « package »). */
  command: string | null;
  run(plan: RemovalPlan, deleteData: boolean): Promise<void>;
}

const KEEP_RUNNING_KEY = 'keepRunning';

const BACKUP_EVERY_MS = 5 * 60_000;
const NOTIFY_EVERY_MS = 60_000;
const UPDATES_EVERY_MS = 6 * 60 * 60_000;

/** Une erreur est journalisée au lieu d'arrêter le serveur. */
export function every(label: string, task: () => unknown, first: number, period: number): NodeJS.Timeout[] {
  const run = () => {
    void Promise.resolve()
      .then(task)
      .catch((error: unknown) => console.error(`[${label}]`, error));
  };
  return [setTimeout(run, first).unref(), setInterval(run, period).unref()];
}

interface UninstallDeps {
  dataFile: string;
  backupDir: string | null;
  autoBackup: AutoBackup;
  uninstaller: Uninstaller | null;
}

/** Ce que la désinstallation propose et supprime. */
function createUninstallControl({ dataFile, backupDir, autoBackup, uninstaller }: UninstallDeps) {
  /** Les données vont être supprimées : plus aucune copie ne doit être écrite, elle resterait après coup. */
  let discarding = false;
  const dataFolder = dataFile === ':memory:' ? '' : dirname(dataFile);
  /** Dossier choisi par la personne : celui par défaut est dans le dossier des données, qui part avec. */
  const chosenBackupFolder = (): string | null => {
    const folder = autoBackup.folder();
    return folder !== null && folder !== backupDir ? folder : null;
  };

  return {
    saveCopy: () => (discarding ? null : autoBackup.run()),

    status(): UninstallStatus {
      if (uninstaller === null) return { available: false, method: null, command: null, dataFolder, backupFolder: null, backupCopies: 0 };
      const backupFolder = chosenBackupFolder();
      return { available: true, method: uninstaller.method, command: uninstaller.command, dataFolder, backupFolder, backupCopies: backupFolder === null ? 0 : autoBackup.ownFiles().length };
    },

    /** La suppression est lancée par run() : l'interface reçoit d'abord la réponse. */
    request({ deleteData, deleteBackups, confirm }: UninstallRequest): UninstallStarted & { run: () => Promise<void> } {
      if (uninstaller === null) throw new RuleError('La désinstallation n’est possible qu’avec l’application installée.');
      if (deleteData && confirm !== DELETE_DATA_CONFIRMATION) throw new RuleError('Tapez SUPPRIMER pour supprimer aussi vos données.');
      const backupFolder = chosenBackupFolder();
      if (deleteData) discarding = true;
      const ownBackups = backupFolder === null ? [] : autoBackup.ownFiles();
      const plan = removalPlan({ dataFile, deleteData, ownBackups, backupFolder, deleteBackups });
      return { uninstalling: true, method: uninstaller.method, command: uninstaller.command, run: () => uninstaller.run(plan, deleteData) };
    },
  };
}

interface UpdateDeps {
  updates: UpdateChecker;
  experimental: Experimental;
  autoBackup: AutoBackup;
  installer: Installer | null;
  restart: (() => void) | undefined;
}

/** Installe la dernière version publiée ou une version expérimentale. */
function createUpdateControl({ updates, experimental, autoBackup, installer, restart }: UpdateDeps) {
  function requireInstaller(): Installer {
    if (installer === null || !installer.supported || restart === undefined) {
      throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
    }
    return installer;
  }

  return {
    async installUpdate(): Promise<{ version: string }> {
      const installer = requireInstaller();
      const { available, latest } = updates.status();
      if (!available || latest === null) throw new RuleError('Aucune nouvelle version à installer.');
      return installer.install(latest.version);
    },

    async installExperimental(typed?: string): Promise<{ version: string }> {
      const installer = requireInstaller();
      const { version, tag, code } = await experimental.find(typed);
      if (version === experimental.status().current) throw new RuleError('Vous avez déjà la dernière version expérimentale.');
      autoBackup.safetyCopy();
      const installed = await installer.install(version, tag);
      experimental.remember(code);
      return installed;
    },

    /** Réinstalle la dernière version publiée, même si son numéro est plus petit. */
    async leaveExperimental(): Promise<{ version: string }> {
      const installer = requireInstaller();
      if (!experimental.status().active) throw new RuleError('Vous utilisez déjà la version normale.');
      const { latest, failed } = await updates.check(true);
      if (failed || latest === null) throw new RuleError('Impossible de vérifier pour le moment : êtes-vous connecté à Internet ?');
      autoBackup.safetyCopy();
      const installed = await installer.install(latest.version);
      experimental.forget();
      return installed;
    },
  };
}

export function createDesktop(options: DesktopOptions) {
  const { services, dataFile, backupDir, url, packaged, send, notificationsSupported, autostart, suggestions, quit, updates, restart, installer = null, errorLog = null, windowed = false, uninstaller = null, show } = options;
  const keepRunning = (): boolean => windowed && services.settings.local(KEEP_RUNNING_KEY, z.boolean(), true);
  const autoBackup = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: backupDir, now: services.now, suggestions });
  const uninstall = createUninstallControl({ dataFile, backupDir, autoBackup, uninstaller });
  const experimental = options.experimental
    ?? createExperimental({ settings: services.settings, current: VERSION, repo: null, installable: false, fetch: globalThis.fetch });
  const updateControl = createUpdateControl({ updates, experimental, autoBackup, installer, restart });
  const notifier = createNotifier({ services, send, url, supported: notificationsSupported });

  return {
    autoBackup,
    notifier,
    updates,

    status(): SystemStatus {
      return {
        dataFile,
        packaged,
        notifications: notifier.status(),
        autostart: { available: autostart.available, enabled: autostart.enabled() },
        keepRunning: { available: windowed, enabled: keepRunning() },
        uninstall: uninstall.status(),
        canQuit: quit !== undefined,
        errorLog: errorLog !== null,
        version: VERSION,
      };
    },

    setAutostart(enabled: boolean): void {
      if (!autostart.available) throw new RuleError('Le lancement au démarrage n’est disponible qu’avec l’application installée.');
      try {
        autostart.set(enabled);
      } catch {
        throw new RuleError('Impossible de modifier le lancement au démarrage sur cet ordinateur.');
      }
    },

    keepRunning,

    setKeepRunning(enabled: boolean): void {
      if (!windowed) throw new RuleError('Ce réglage n’existe qu’avec l’application installée.');
      services.settings.setLocal(KEEP_RUNNING_KEY, enabled);
    },

    uninstall: uninstall.request,

    openBackupFolder(): void {
      const folder = autoBackup.status().folder;
      if (folder === null) throw new RuleError('Choisissez d’abord un dossier de sauvegarde.');
      ensureFolder(folder);
      options.openFolder(folder);
    },

    openErrorLog(): void {
      if (errorLog === null || !existsSync(errorLog)) throw new RuleError('Aucune erreur enregistrée pour l’instant.');
      options.openFolder(errorLog);
    },

    quit,

    /** Faux sans fenêtre : l'appelant ouvre alors la page dans le navigateur. */
    show(path: string): boolean {
      show?.(path);
      return show !== undefined;
    },

    experimental,
    ...updateControl,
    restart,

    start(): () => void {
      try {
        autostart.refresh();
      } catch {
        // réécrite au prochain changement de réglage
      }
      autoBackup.restrictExisting();
      const timers = [
        every('sauvegarde automatique', uninstall.saveCopy, 5_000, BACKUP_EVERY_MS),
        every('notifications', () => notifier.tick(), 10_000, NOTIFY_EVERY_MS),
        every('mises à jour', () => updates.check(), 20_000, UPDATES_EVERY_MS),
      ].flat();
      return () => {
        for (const timer of timers) clearTimeout(timer);
        uninstall.saveCopy();
      };
    },
  };
}

export type Desktop = ReturnType<typeof createDesktop>;

export function inertDesktop(services: Services, dataFile = ':memory:'): Desktop {
  return createDesktop({
    services,
    dataFile,
    backupDir: null,
    url: '',
    packaged: false,
    send: async () => false,
    notificationsSupported: false,
    autostart: createAutostart(false),
    suggestions: () => [],
    openFolder: () => undefined,
    updates: createUpdateChecker({
      settings: services.settings,
      current: VERSION,
      repo: REPOSITORY,
      enabledByDefault: false,
      fetch: async () => {
        throw new Error('hors ligne');
      },
      now: services.now,
    }),
  });
}

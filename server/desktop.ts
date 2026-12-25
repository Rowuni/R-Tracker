import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { DELETE_DATA_CONFIRMATION, type FolderSuggestion, type SystemStatus, type UninstallMethod, type UninstallRequest, type UninstallStarted, type UninstallStatus } from '../shared/system';
import { createAutostart, type Autostart } from './autostart';
import { RuleError } from './errors';
import type { SendNotification } from './notify';
import type { Services } from './services';
import { createAutoBackup, ensureFolder } from './services/auto-backup';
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
  /** Application de bureau : raccourci clavier valable même fenêtre fermée. */
  callShortcut?: CallShortcut;
  updates: UpdateChecker;
  installer?: Installer | null;
  restart?: () => void;
  uninstaller?: Uninstaller | null;
}

export interface CallShortcut {
  /** Faux si le raccourci n'a pas pu être pris : un autre programme l'utilise. */
  set(enabled: boolean): boolean;
}

/** Télécharge et prépare une nouvelle version ; restart() l'installe. */
export interface Installer {
  supported: boolean;
  install(version: string): Promise<{ version: string }>;
}

/** Retire R-Tracker de l'ordinateur : l'application de bureau l'arrête, supprime ce qui est demandé puis se retire. */
export interface Uninstaller {
  method: UninstallMethod;
  /** Commande à taper pour retirer le paquet (méthode « package »). */
  command: string | null;
  run(plan: RemovalPlan, deleteData: boolean): Promise<void>;
}

const KEEP_RUNNING_KEY = 'keepRunning';
const CALL_SHORTCUT_KEY = 'callShortcut';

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

export function createDesktop(options: DesktopOptions) {
  const { services, dataFile, backupDir, url, packaged, send, notificationsSupported, autostart, suggestions, quit, updates, restart, installer = null, errorLog = null, windowed = false, uninstaller = null, show, callShortcut } = options;
  const callShortcutEnabled = (): boolean => callShortcut !== undefined && services.settings.local(CALL_SHORTCUT_KEY, z.boolean(), true);
  let callShortcutBusy = false;
  const applyCallShortcut = (): void => {
    callShortcutBusy = callShortcut?.set(callShortcutEnabled()) === false;
  };
  const keepRunning = (): boolean => windowed && services.settings.local(KEEP_RUNNING_KEY, z.boolean(), true);
  const autoBackup = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: backupDir, now: services.now, suggestions });
  /** Les données vont être supprimées : plus aucune copie ne doit être écrite, elle resterait après coup. */
  let discarding = false;
  const saveCopy = () => (discarding ? null : autoBackup.run());
  const dataFolder = dataFile === ':memory:' ? '' : dirname(dataFile);
  /** Dossier choisi par la personne : celui par défaut est dans le dossier des données, qui part avec. */
  const chosenBackupFolder = (): string | null => {
    const folder = autoBackup.folder();
    return folder !== null && folder !== backupDir ? folder : null;
  };
  function uninstallStatus(): UninstallStatus {
    if (uninstaller === null) return { available: false, method: null, command: null, dataFolder, backupFolder: null, backupCopies: 0 };
    const backupFolder = chosenBackupFolder();
    return { available: true, method: uninstaller.method, command: uninstaller.command, dataFolder, backupFolder, backupCopies: backupFolder === null ? 0 : autoBackup.ownFiles().length };
  }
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
        callShortcut: { available: callShortcut !== undefined, enabled: callShortcutEnabled(), busy: callShortcutBusy },
        uninstall: uninstallStatus(),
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

    setCallShortcut(enabled: boolean): void {
      if (callShortcut === undefined) throw new RuleError('Ce réglage n’existe qu’avec l’application installée.');
      services.settings.setLocal(CALL_SHORTCUT_KEY, enabled);
      applyCallShortcut();
    },

    /** La suppression est lancée par run() : l'interface reçoit d'abord la réponse. */
    uninstall(request: UninstallRequest): UninstallStarted & { run: () => Promise<void> } {
      if (uninstaller === null) throw new RuleError('La désinstallation n’est possible qu’avec l’application installée.');
      if (request.deleteData && request.confirm !== DELETE_DATA_CONFIRMATION) throw new RuleError('Tapez SUPPRIMER pour supprimer aussi vos données.');
      const backupFolder = chosenBackupFolder();
      if (request.deleteData) discarding = true;
      const plan = removalPlan({
        dataFile,
        deleteData: request.deleteData,
        ownBackups: backupFolder === null ? [] : autoBackup.ownFiles(),
        backupFolder,
        deleteBackups: request.deleteBackups,
      });
      return { uninstalling: true, method: uninstaller.method, command: uninstaller.command, run: () => uninstaller.run(plan, request.deleteData) };
    },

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

    async installUpdate(): Promise<{ version: string }> {
      if (installer === null || !installer.supported || restart === undefined) {
        throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
      }
      const { available, latest } = updates.status();
      if (!available || latest === null) throw new RuleError('Aucune nouvelle version à installer.');
      return installer.install(latest.version);
    },

    restart,

    start(): () => void {
      try {
        autostart.refresh();
      } catch {
        // réécrite au prochain changement de réglage
      }
      applyCallShortcut();
      autoBackup.restrictExisting();
      const timers = [
        every('sauvegarde automatique', saveCopy, 5_000, BACKUP_EVERY_MS),
        every('notifications', () => notifier.tick(), 10_000, NOTIFY_EVERY_MS),
        every('mises à jour', () => updates.check(), 20_000, UPDATES_EVERY_MS),
      ].flat();
      return () => {
        for (const timer of timers) clearTimeout(timer);
        saveCopy();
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

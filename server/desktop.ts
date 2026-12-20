import { existsSync } from 'node:fs';
import { z } from 'zod';
import type { FolderSuggestion, SystemStatus } from '../shared/system';
import type { SearchRunner } from './agent/search-runner';
import { startProfileSearch } from './agent/start-search';
import { createAutostart, type Autostart } from './autostart';
import { RuleError } from './errors';
import type { SendNotification } from './notify';
import type { Services } from './services';
import { createAutoBackup, ensureFolder } from './services/auto-backup';
import { createNotifier } from './services/notifier';
import { createScheduledSearch } from './services/scheduled-search';
import { createUpdateChecker, type UpdateChecker } from './services/updates';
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
  updates: UpdateChecker;
  installer?: Installer | null;
  restart?: () => void;
  runner?: SearchRunner | null;
}

/** Télécharge et prépare une nouvelle version ; restart() l'installe. */
export interface Installer {
  supported: boolean;
  install(version: string): Promise<{ version: string }>;
}

const KEEP_RUNNING_KEY = 'keepRunning';

const BACKUP_EVERY_MS = 5 * 60_000;
const NOTIFY_EVERY_MS = 60_000;
const SCHEDULE_EVERY_MS = 60_000;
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
  const { services, dataFile, backupDir, url, packaged, send, notificationsSupported, autostart, suggestions, quit, updates, restart, installer = null, runner = null, errorLog = null, windowed = false } = options;
  const keepRunning = (): boolean => windowed && services.settings.local(KEEP_RUNNING_KEY, z.boolean(), true);
  const autoBackup = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: backupDir, now: services.now, suggestions });
  const notifier = createNotifier({ services, send, url, supported: notificationsSupported });
  const schedule = createScheduledSearch({
    services,
    runner,
    start: () => {
      if (runner === null) throw new RuleError('Recherche impossible ici');
      return startProfileSearch(services, runner);
    },
    notify: async (notification) => (notificationsSupported && notifier.status().enabled ? send(notification) : false),
    url,
  });

  return {
    autoBackup,
    notifier,
    schedule,
    updates,

    status(): SystemStatus {
      return {
        dataFile,
        packaged,
        notifications: notifier.status(),
        autostart: { available: autostart.available, enabled: autostart.enabled() },
        keepRunning: { available: windowed, enabled: keepRunning() },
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
      const timers = [
        every('sauvegarde automatique', () => autoBackup.run(), 5_000, BACKUP_EVERY_MS),
        every('notifications', () => notifier.tick(), 10_000, NOTIFY_EVERY_MS),
        every('mises à jour', () => updates.check(), 20_000, UPDATES_EVERY_MS),
        every('recherche programmée', () => schedule.tick(), 30_000, SCHEDULE_EVERY_MS),
      ].flat();
      return () => {
        for (const timer of timers) clearTimeout(timer);
        autoBackup.run();
      };
    },
  };
}

export type Desktop = ReturnType<typeof createDesktop>;

export function inertDesktop(services: Services, dataFile = ':memory:'): Desktop {
  return createDesktop({
    runner: null,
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

import { existsSync } from 'node:fs';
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
import type { Installer } from './services/self-update';
import { createUpdateChecker, type UpdateChecker } from './services/updates';
import { REPOSITORY, VERSION } from './version';

export interface DesktopOptions {
  services: Services;
  dataFile: string;
  /** Dossier des sauvegardes automatiques par défaut ; null : aucune sans choix explicite. */
  backupDir: string | null;
  /** Adresse de l'application, ouverte d'un clic sur une notification. */
  url: string;
  packaged: boolean;
  send: SendNotification;
  notificationsSupported: boolean;
  autostart: Autostart;
  suggestions: () => FolderSuggestion[];
  /** Ouvre un dossier, ou un fichier avec le programme associé. */
  openFolder: (path: string) => void;
  /** Journal des erreurs (voir captureErrors) ; null : aucun. */
  errorLog?: string | null;
  /** Arrêt de l'application depuis l'interface ; absent : impossible (code source, tests). */
  quit?: () => void;
  updates: UpdateChecker;
  /** Installation des nouvelles versions ; null : impossible ici (code source, système sans exécutable publié). */
  installer?: Installer | null;
  /** Arrêt puis relance de l'exécutable, une fois une nouvelle version installée. */
  restart?: () => void;
  /** Lanceur des recherches Claude Code ; null : pas de recherche programmée. */
  runner?: SearchRunner | null;
}

/** Assez souvent pour qu'un autre ordinateur qui partage le dossier trouve des données à jour. */
const BACKUP_EVERY_MS = 5 * 60_000;
const NOTIFY_EVERY_MS = 60_000;
const SCHEDULE_EVERY_MS = 60_000;
/** La vérification elle-même n'a lieu qu'une fois par semaine : voir createUpdateChecker. */
const UPDATES_EVERY_MS = 6 * 60 * 60_000;

/**
 * Tâche régulière : une première fois après `first` ms, puis toutes les `period` ms. Une erreur, même levée
 * sans promesse, est journalisée au lieu d'arrêter le serveur ; les minuteurs ne le retiennent pas ouvert.
 */
export function every(label: string, task: () => unknown, first: number, period: number): NodeJS.Timeout[] {
  const run = () => {
    void Promise.resolve()
      .then(task)
      .catch((error: unknown) => console.error(`[${label}]`, error));
  };
  return [setTimeout(run, first).unref(), setInterval(run, period).unref()];
}

/** Ce qui relie l'application à l'ordinateur : sauvegardes, notifications, lancement à l'ouverture de session. */
export function createDesktop(options: DesktopOptions) {
  const { services, dataFile, backupDir, url, packaged, send, notificationsSupported, autostart, suggestions, quit, updates, restart, installer = null, runner = null, errorLog = null } = options;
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

    /** Installe la dernière version trouvée ; l'appelant relance ensuite l'application (restart). */
    async installUpdate(): Promise<{ version: string }> {
      if (installer === null || !installer.supported || restart === undefined) {
        throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
      }
      const { available, latest } = updates.status();
      if (!available || latest === null) throw new RuleError('Aucune nouvelle version à installer.');
      return installer.install(latest.version);
    },

    restart,

    /** Tâches régulières du serveur lancé pour de vrai ; renvoie de quoi les arrêter, après une dernière copie. */
    start(): () => void {
      try {
        autostart.refresh();
      } catch {
        // l'entrée sera réécrite au prochain changement dans les paramètres
      }
      const timers = [
        every('sauvegarde automatique', () => autoBackup.run(), 5_000, BACKUP_EVERY_MS),
        every('notifications', () => notifier.tick(), 10_000, NOTIFY_EVERY_MS),
        every('mises à jour', () => updates.check(), 20_000, UPDATES_EVERY_MS),
        every('recherche programmée', () => schedule.tick(), 30_000, SCHEDULE_EVERY_MS),
        // Après une mise à jour : l'ancienne version a fini de s'arrêter, son fichier peut être effacé.
        setTimeout(() => installer?.cleanup(), 10_000).unref(),
      ].flat();
      return () => {
        for (const timer of timers) clearTimeout(timer);
        autoBackup.run();
      };
    },
  };
}

export type Desktop = ReturnType<typeof createDesktop>;

/** Bureau inerte, pour les tests et l'API seule : rien n'est écrit ni affiché hors de la base. */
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

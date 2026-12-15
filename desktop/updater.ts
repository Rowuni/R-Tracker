import type { Installer } from '../server/desktop';
import { RuleError } from '../server/errors';

/** Ce que R-Tracker utilise de l'autoUpdater d'electron-updater. */
export interface UpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  checkForUpdates(): Promise<{ updateInfo: { version: string } } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface DesktopInstaller extends Installer {
  /** Quitte et installe la version téléchargée. Le serveur doit déjà être arrêté. Faux si rien n'est prêt. */
  apply(): boolean;
}

/**
 * macOS refuse de remplacer une application non signée ; une installation .deb
 * passe par le gestionnaire de paquets.
 */
export function updatesInstallable({ packaged, platform, env }: { packaged: boolean; platform: NodeJS.Platform; env: NodeJS.ProcessEnv }): boolean {
  if (!packaged) return false;
  return platform === 'win32' || (platform === 'linux' && env.APPIMAGE !== undefined);
}

/** Version vérifiée par electron-updater (empreinte SHA-512 publiée avec la version). */
export function createUpdater(updater: UpdaterLike, supported: boolean): DesktopInstaller {
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  let busy = false;
  let ready: string | null = null;

  return {
    supported,

    async install(version: string): Promise<{ version: string }> {
      if (!supported) throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
      if (busy) throw new RuleError('Une installation est déjà en cours.');
      busy = true;
      try {
        let offered: string | undefined;
        try {
          offered = (await updater.checkForUpdates())?.updateInfo.version;
          if (offered === version) await updater.downloadUpdate();
        } catch (error) {
          console.error('[mise à jour]', error);
          throw new RuleError('Téléchargement impossible : êtes-vous connecté à Internet ?');
        }
        if (offered !== version) throw new RuleError('La version {0} n’est plus celle proposée : vérifiez de nouveau les mises à jour.', version);
        ready = version;
        return { version };
      } finally {
        busy = false;
      }
    },

    apply(): boolean {
      if (ready === null) return false;
      updater.quitAndInstall(true, true);
      return true;
    },
  };
}

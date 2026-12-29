import type { Installer } from '../server/desktop';
import { RuleError } from '../server/errors';
import { REPOSITORY } from '../server/version';

/** Ce que R-Tracker utilise de l'autoUpdater d'electron-updater. */
export interface UpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  allowPrerelease: boolean;
  disableDifferentialDownload: boolean;
  setFeedURL(feed: { provider: 'generic'; url: string } | { provider: 'github'; owner: string; repo: string }): void;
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
export function createUpdater(updater: UpdaterLike, supported: boolean, repository: string | null = REPOSITORY): DesktopInstaller {
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  // Quitter une version expérimentale ramène à un numéro plus petit. Seule la version demandée s'installe.
  updater.allowDowngrade = true;
  // Une version expérimentale ne doit pas chercher les préversions d'elle-même.
  updater.allowPrerelease = false;
  let elsewhere = false;
  let busy = false;
  let ready: string | null = null;

  /** La page de cette étiquette, ou celle des versions publiées. */
  function pointTo(tag: string | undefined): void {
    if (repository === null || (tag === undefined && !elsewhere)) return;
    const [owner, repo] = repository.split('/') as [string, string];
    updater.setFeedURL(tag === undefined ? { provider: 'github', owner, repo } : { provider: 'generic', url: `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}` });
    // Entre deux versions éloignées, télécharger seulement les différences n'apporte rien.
    updater.disableDifferentialDownload = tag !== undefined;
    elsewhere = tag !== undefined;
  }

  return {
    supported,

    async install(version: string, tag?: string): Promise<{ version: string }> {
      if (!supported) throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
      if (busy) throw new RuleError('Une installation est déjà en cours.');
      busy = true;
      try {
        pointTo(tag);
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

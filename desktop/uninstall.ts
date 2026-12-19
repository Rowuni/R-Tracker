import { posix, win32 } from 'node:path';

/** Comment l'application se retire une fois arrêtée. */
export type Removal =
  | { method: 'uninstaller'; program: string }
  | { method: 'trash'; path: string }
  | { method: 'package'; command: string };

export interface RemovalSource {
  platform: NodeJS.Platform;
  packaged: boolean;
  execPath: string;
  /** Chemin du fichier .AppImage lancé (variable APPIMAGE). */
  appImage: string | undefined;
  exists: (path: string) => boolean;
}

/** Nom du paquet .deb : celui de package.json. */
const DEB_PACKAGE = 'r-tracker';

/** Le programme de désinstallation que l'installateur Windows dépose à côté de R-Tracker.exe. */
const WINDOWS_UNINSTALLER = 'Uninstall R-Tracker.exe';

/**
 * Nul tant que R-Tracker n'est pas installé : lancé depuis le code source ou un dossier décompressé,
 * il n'y a rien à désinstaller.
 */
export function removalFor({ platform, packaged, execPath, appImage, exists }: RemovalSource): Removal | null {
  if (!packaged) return null;
  if (platform === 'win32') {
    const program = win32.join(win32.dirname(execPath), WINDOWS_UNINSTALLER);
    return exists(program) ? { method: 'uninstaller', program } : null;
  }
  if (platform === 'darwin') {
    const end = execPath.indexOf('.app/');
    return end < 0 ? null : { method: 'trash', path: posix.normalize(execPath.slice(0, end + '.app'.length)) };
  }
  if (appImage !== undefined) return { method: 'trash', path: appImage };
  return { method: 'package', command: `sudo apt remove ${DEB_PACKAGE}` };
}

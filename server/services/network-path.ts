// Un dossier réseau reçoit toutes les données à chaque sauvegarde, et s'y connecter transmet
// l'identité Windows de la personne : il demande une confirmation.
import { realpathSync } from 'node:fs';
import { win32 } from 'node:path';

/** \\serveur\partage, //serveur/partage, \\?\UNC\… */
const UNC = /^[\\/]{2}/;

/** Destination réelle du dossier, ou de son premier parent existant. */
function destination(path: string, realpath: (path: string) => string): string {
  for (let current = path; ; current = win32.dirname(current)) {
    try {
      return realpath(current);
    } catch {
      if (win32.dirname(current) === current) return current;
    }
  }
}

/**
 * Sous Windows seulement : ailleurs, un partage monté ne se distingue pas d'un dossier.
 * Un lecteur réseau (Z:) se reconnaît à sa destination.
 */
export function isNetworkPath(path: string, platform: NodeJS.Platform = process.platform, realpath: (path: string) => string = realpathSync.native): boolean {
  if (platform !== 'win32') return false;
  return UNC.test(path) || UNC.test(destination(path, realpath));
}

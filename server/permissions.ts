// Données personnelles : lisibles par leur seul propriétaire (macOS, Linux). Sous Windows, les droits
// du dossier de l'utilisateur isolent déjà les comptes, et chmod n'y change rien.
import { chmodSync } from 'node:fs';

export const PRIVATE_FILE = 0o600;
export const PRIVATE_FOLDER = 0o700;

/** Sans effet si le fichier n'existe pas ou appartient à quelqu'un d'autre. */
export function restrict(path: string, mode: number = PRIVATE_FILE): void {
  try {
    chmodSync(path, mode);
  } catch {
    // le fichier reste utilisable
  }
}

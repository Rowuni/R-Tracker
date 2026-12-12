import { win32 } from 'node:path';

/**
 * Chemin complet d'un programme de Windows (relatif au dossier de Windows) : lancé par son seul nom, il serait
 * d'abord cherché dans le dossier courant, où un fichier piégé du même nom pourrait l'attendre.
 */
export function windowsProgram(relative: string, env: NodeJS.ProcessEnv = process.env): string {
  const root = env.SystemRoot ?? env.windir;
  return root ? win32.join(root, relative) : win32.basename(relative);
}

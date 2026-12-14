import { win32 } from 'node:path';

/** Chemin complet : sinon un fichier piégé du dossier courant pourrait être lancé à sa place. */
export function windowsProgram(relative: string, env: NodeJS.ProcessEnv = process.env): string {
  const root = env.SystemRoot ?? env.windir;
  return root ? win32.join(root, relative) : win32.basename(relative);
}

import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** L'exécutable 2.2 et antérieurs extrayait l'interface dans web/, marqué par web/.version. */
export function removeLegacyWeb(dataDir: string): boolean {
  const dir = join(dataDir, 'web');
  if (!existsSync(join(dir, '.version'))) return false;
  try {
    rmSync(dir, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

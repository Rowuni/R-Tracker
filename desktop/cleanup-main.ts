// Nettoyage lancé par R-Tracker juste avant de s'arrêter, pour la désinstallation : attend sa fin,
// supprime ce que le plan désigne, puis lance le programme de désinstallation.
// Assemblé en cleanup.cjs par scripts/build-desktop.mjs, lancé avec ELECTRON_RUN_AS_NODE=1.
import { appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodePlan, fileDeps, runCleanup } from './cleanup';

/** Sans fenêtre ni console : seul ce fichier dit ce qui n'a pas pu être supprimé. */
const LOG = join(tmpdir(), 'r-tracker-uninstall.log');

function note(text: string): void {
  try {
    appendFileSync(LOG, `${new Date().toISOString()} ${text}\n`);
  } catch {
    // rien d'autre à faire
  }
}

async function main(): Promise<void> {
  try {
    const { failed } = await runCleanup(decodePlan(process.argv[2] ?? ''), fileDeps());
    if (failed.length > 0) note(`Non supprimés, à retirer à la main :\n${failed.join('\n')}`);
  } catch (error) {
    note(`Nettoyage impossible : ${error instanceof Error ? error.message : String(error)}`);
  }
}

void main();

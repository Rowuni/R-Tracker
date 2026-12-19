import { readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { ERROR_LOG_NAME } from './error-log';
import { isBackupFileName } from './services/auto-backup';

/** Ce qu'il reste à supprimer une fois R-Tracker arrêté. */
export interface RemovalPlan {
  /** Fichiers et dossiers de R-Tracker, un par un. */
  remove: string[];
  /** Dossiers retirés seulement s'ils sont vides : ils peuvent contenir autre chose. */
  removeIfEmpty: string[];
}

export interface RemovalOptions {
  dataFile: string;
  deleteData: boolean;
  /** Copies de cet ordinateur dans le dossier de sauvegarde choisi par l'utilisateur. */
  ownBackups: string[];
  /** Dossier de sauvegarde choisi, hors du dossier des données. */
  backupFolder: string | null;
  deleteBackups: boolean;
  list?: (dir: string) => string[];
}

function listNames(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Scripts que l'AppImage recopie dans le dossier « mcp » (desktop/main.ts). */
const MCP_SCRIPTS = ['mcp.cjs', 'cleanup.cjs'];
/** Écrit puis supprimé à chaque essai du dossier de sauvegarde. */
const WRITE_TEST = '.r-tracker-write-test';

/**
 * Jamais un dossier entier, sauf le profil de la fenêtre, que R-Tracker crée lui-même : STAGE_DB ou
 * STAGE_DATA_DIR peuvent désigner un dossier qui sert aussi à autre chose, avec ses propres
 * « backups » ou « mcp ». Les fichiers de R-Tracker sont nommés un par un, les dossiers partent vides.
 */
export function removalPlan({ dataFile, deleteData, ownBackups, backupFolder, deleteBackups, list = listNames }: RemovalOptions): RemovalPlan {
  const plan: RemovalPlan = { remove: [], removeIfEmpty: [] };
  if (!deleteData || dataFile === ':memory:') return plan;

  const dir = dirname(dataFile);
  const name = basename(dataFile);
  const backups = join(dir, 'backups');
  const mcp = join(dir, 'mcp');
  // « r-tracker.db.v3.bak » : copie faite avant un changement de format.
  const formatCopy = new RegExp(`^${escapeRegExp(name)}\\.v\\d+\\.bak$`);
  plan.remove.push(
    dataFile, `${dataFile}-wal`, `${dataFile}-shm`,
    ...list(dir).filter((entry) => formatCopy.test(entry)).map((entry) => join(dir, entry)),
    join(dir, ERROR_LOG_NAME), join(dir, `${ERROR_LOG_NAME}.1`),
    ...list(backups).filter((entry) => isBackupFileName(entry) || entry === WRITE_TEST).map((entry) => join(backups, entry)),
    ...MCP_SCRIPTS.map((script) => join(mcp, script)),
    join(dir, 'electron'),
  );
  if (deleteBackups && backupFolder !== null) {
    plan.remove.push(...ownBackups);
    plan.removeIfEmpty.push(backupFolder);
  }
  plan.removeIfEmpty.push(backups, mcp, dir);
  return plan;
}

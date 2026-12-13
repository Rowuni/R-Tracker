// Point d'entrée de l'exécutable autonome (Node SEA) : application web par défaut, serveur MCP avec --mcp.
import './quiet-warnings';
import { userDataDir } from '../config';
import { VERSION } from '../version';
import { extractWeb } from './web-assets';

declare const STAGE_BUILD_ID: string;

// Avant d'installer une mise à jour, l'ancienne version vérifie que la nouvelle se lance sur cet ordinateur.
if (process.argv.includes('--version')) {
  process.stdout.write(`${VERSION}\n`);
} else if (process.argv.includes('--mcp')) {
  void import('../mcp/index');
} else {
  process.env.STAGE_WEB_DIR = extractWeb(userDataDir(), STAGE_BUILD_ID);
  void import('../index');
}

import './quiet-warnings';
import { userDataDir } from '../config';
import { VERSION } from '../version';
import { extractWeb } from './web-assets';

declare const STAGE_BUILD_ID: string;

// Permet de tester une mise à jour avant de l'installer.
if (process.argv.includes('--version')) {
  process.stdout.write(`${VERSION}\n`);
} else if (process.argv.includes('--mcp')) {
  void import('../mcp/index');
} else {
  process.env.STAGE_WEB_DIR = extractWeb(userDataDir(), STAGE_BUILD_ID);
  void import('../index');
}

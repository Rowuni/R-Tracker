// Lance Vitest depuis le chemin réel du projet. Sous Windows, un terminal VS Code démarre souvent
// en « c:\ » minuscule : Vitest se charge alors deux fois et tous les tests échouent.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
const cli = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const { status } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', cli, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(status ?? 1);

#!/usr/bin/env node
// Construit l'exécutable autonome de R-Tracker pour le système courant (Node SEA) :
// un seul fichier, sans Node ni npm à installer, interface web et serveur MCP compris.
// Prérequis : `npm run build` (dossier dist/). Résultat : release/r-tracker[.exe]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { build } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const WORK = join(ROOT, 'build', 'standalone');
const OUT_DIR = join(ROOT, 'release');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const exeName = process.platform === 'win32' ? 'r-tracker.exe' : 'r-tracker';
const output = join(OUT_DIR, exeName);

function step(label) {
  console.info(`\n› ${label}`);
}

/** Tous les fichiers du dossier et de ses sous-dossiers. */
function filesOf(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

step('Interface web embarquée (dist/)');
let files;
try {
  files = filesOf(DIST);
} catch {
  console.error('dist/ introuvable : lancez d’abord « npm run build ».');
  process.exit(1);
}
const web = Object.fromEntries(files.map((file) => [relative(DIST, file).replaceAll('\\', '/'), readFileSync(file).toString('base64')]));
const webJson = JSON.stringify(web);
const buildId = `${version}-${createHash('sha256').update(webJson).digest('hex').slice(0, 12)}`;
writeFileSync(join(WORK, 'web.json'), webJson);
console.info(`  ${files.length} fichiers, version ${buildId}`);

step('Serveur en un seul fichier (esbuild)');
const main = join(WORK, 'main.cjs');
await build({
  entryPoints: [join(ROOT, 'server', 'standalone', 'main.ts')],
  outfile: main,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  // Les modules natifs de Node restent des require() : seuls ceux-là sont permis dans un exécutable SEA.
  external: ['node:*'],
  define: { 'import.meta.dirname': '__dirname', STAGE_BUILD_ID: JSON.stringify(buildId) },
  legalComments: 'none',
  logLevel: 'warning',
});

step('Préparation du blob SEA');
const blob = join(WORK, 'sea-prep.blob');
const config = join(WORK, 'sea-config.json');
writeFileSync(config, JSON.stringify({
  main,
  output: blob,
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
  useSnapshot: false,
  assets: { 'web.json': join(WORK, 'web.json') },
}));
execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

step(`Injection dans une copie de Node ${process.version}`);
rmSync(output, { force: true });
copyFileSync(process.execPath, output);
if (process.platform === 'darwin') execFileSync('codesign', ['--remove-signature', output], { stdio: 'inherit' });
const postject = join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js');
execFileSync(process.execPath, [
  postject, output, 'NODE_SEA_BLOB', blob,
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
  ...(process.platform === 'darwin' ? ['--macho-segment-name', 'NODE_SEA'] : []),
], { stdio: 'inherit' });
if (process.platform === 'darwin') execFileSync('codesign', ['--sign', '-', output], { stdio: 'inherit' });

const size = (statSync(output).size / 1024 / 1024).toFixed(0);
console.info(`\n✓ ${relative(ROOT, output)} (${size} Mo)\n`);

#!/usr/bin/env node
// Assemble l'application de bureau dans build/desktop. Prérequis : npm run build.
// --dev : données du projet (data/), comme npm start, au lieu du dossier de l'utilisateur.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'build', 'desktop');
const dev = process.argv.includes('--dev');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ introuvable : lancez d’abord « npm run build ».');
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });

/**
 * zod réexporte une cinquantaine de traductions de ses messages (z.locales, 1,3 Mo de sources),
 * qu'esbuild ne sait pas élaguer. Ni R-Tracker ni ses dépendances ne s'en servent.
 */
const zodWithoutLocales = {
  name: 'zod-sans-traductions',
  setup(builder) {
    let replaced = 0;
    builder.onResolve({ filter: /^\.\.\/locales\/index\.js$/ }, (args) => {
      if (!/[\\/]zod[\\/]v4[\\/](classic|core|mini)[\\/]/.test(args.importer)) return undefined;
      replaced++;
      return { path: 'locales', namespace: 'zod-locales' };
    });
    builder.onLoad({ filter: /.*/, namespace: 'zod-locales' }, () => ({ contents: 'export {};', loader: 'js' }));
    // Si zod change de structure, le dire plutôt que de laisser le paquet regrossir.
    builder.onEnd((result) => {
      if (result.errors.length === 0 && replaced === 0) throw new Error('zod-sans-traductions : zod/v4/locales introuvable, à revoir');
    });
  },
};

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron', 'node:*'],
  define: {
    STAGE_PACKAGED: JSON.stringify(!dev),
    // En --dev, ROOT désigne le projet : data/, dist/ et bin/mcp.mjs y sont.
    'import.meta.dirname': dev ? JSON.stringify(join(ROOT, 'server')) : '__dirname',
  },
  // Démarrage plus rapide. keepNames : les erreurs gardent des noms de fonctions lisibles.
  minify: !dev,
  keepNames: true,
  plugins: [zodWithoutLocales],
  legalComments: 'none',
  logLevel: 'warning',
};
await build({ ...common, entryPoints: [join(ROOT, 'desktop', 'main.ts')], outfile: join(OUT, 'main.cjs') });
// Lancé par les clients MCP avec ELECTRON_RUN_AS_NODE=1.
await build({ ...common, entryPoints: [join(ROOT, 'server', 'mcp', 'index.ts')], outfile: join(OUT, 'mcp.cjs') });
// Lancé à la désinstallation, avant l'arrêt de R-Tracker, de la même façon.
await build({ ...common, entryPoints: [join(ROOT, 'desktop', 'cleanup-main.ts')], outfile: join(OUT, 'cleanup.cjs') });

cpSync(DIST, join(OUT, 'web'), { recursive: true });
cpSync(join(ROOT, 'desktop', 'icons'), join(OUT, 'icons'), { recursive: true });

// Sans dépendances : tout est dans main.cjs, mcp.cjs et cleanup.cjs.
writeFileSync(join(OUT, 'package.json'), JSON.stringify({
  name: pkg.name,
  productName: 'R-Tracker',
  version: pkg.version,
  description: pkg.description,
  license: pkg.license,
  homepage: pkg.homepage,
  author: { name: 'Rowuni', url: 'https://github.com/Rowuni' },
  main: 'main.cjs',
}, null, 2));

// Relais posés dans resources/app, à côté d'app.asar (electron-builder.yml).
const relays = join(ROOT, 'build', 'relays');
rmSync(relays, { recursive: true, force: true });
mkdirSync(relays, { recursive: true });
for (const script of ['mcp.cjs', 'cleanup.cjs']) writeFileSync(join(relays, script), `require('../app.asar/${script}');\n`);

console.info(`build/desktop prêt (${dev ? 'développement' : 'à empaqueter'}), version ${pkg.version}`);

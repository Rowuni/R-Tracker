/**
 * Construit l'extension de navigateur « Ajouter à R-Tracker », en deux variantes : Chrome et Edge
 * veulent un service worker, Firefox un script d'arrière-plan, et chacun signale le champ de l'autre.
 *   build/extension/                            Chrome, Edge : dossier à charger en mode développeur
 *   build/extension-firefox/                    Firefox : module temporaire, vérifications de Mozilla
 *   dist/r-tracker-extension.zip            archive téléchargeable depuis l'application (Paramètres)
 *   release/r-tracker-extension.zip         archive jointe aux versions publiées, envoyée à Chrome et Edge
 *   release/r-tracker-extension-firefox.zip archive envoyée à addons.mozilla.org
 * Les icônes sont dessinées ici, d'après le logo : aucun fichier image dans le dépôt.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';
import { build } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const SOURCE = join(ROOT, 'extension');
const ARCHIVE = 'r-tracker-extension.zip';

/** Ce que chaque navigateur ajoute au manifeste commun (extension/static/manifest.json). */
const TARGETS = [
  { dir: 'extension', archive: ARCHIVE, manifest: { background: { service_worker: 'background.js' } } },
  {
    dir: 'extension-firefox',
    archive: 'r-tracker-extension-firefox.zip',
    manifest: {
      background: { scripts: ['background.js'] },
      browser_specific_settings: {
        // Ne doit plus jamais changer après la première publication.
        gecko: { id: 'r-tracker@rowuni.github.io', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } },
        gecko_android: { strict_min_version: '142.0' },
      },
    },
  },
];
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

/* ------------------------------ Icônes ------------------------------ */

/** Couleur du logo, lue dans public/favicon.svg : l'icône de l'extension reste identique à celle de l'application. */
const BRAND = (() => {
  const hex = /<rect width="32" height="32" rx="8" fill="#([0-9a-f]{6})"/i.exec(readFileSync(join(ROOT, 'public', 'favicon.svg'), 'utf8'))?.[1];
  if (!hex) throw new Error('Couleur du logo introuvable dans public/favicon.svg');
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
})();

/** Logo (public/favicon.svg) : carré arrondi de la couleur du logo et trois colonnes blanches, dans un repère 32 × 32. */
const SHAPES = [
  { x: 0, y: 0, w: 32, h: 32, r: 8, color: BRAND, alpha: 1 },
  { x: 7, y: 8, w: 4.5, h: 16, r: 1.6, color: [255, 255, 255], alpha: 0.45 },
  { x: 13.75, y: 8, w: 4.5, h: 11, r: 1.6, color: [255, 255, 255], alpha: 0.7 },
  { x: 20.5, y: 8, w: 4.5, h: 6.5, r: 1.6, color: [255, 255, 255], alpha: 1 },
];

function inside(shape, px, py) {
  const { x, y, w, h, r } = shape;
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

/** PNG carré de `size` pixels, lissé par suréchantillonnage 4 × 4. */
function icon(size) {
  const SAMPLES = 4;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0; // filtre « aucun »
    for (let px = 0; px < size; px++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = ((px + (sx + 0.5) / SAMPLES) / size) * 32;
          const y = ((py + (sy + 0.5) / SAMPLES) / size) * 32;
          let [cr, cg, cb, ca] = [0, 0, 0, 0];
          for (const shape of SHAPES) {
            if (!inside(shape, x, y)) continue;
            const sa = shape.alpha;
            const out = sa + ca * (1 - sa);
            [cr, cg, cb] = [0, 1, 2].map((i) => (shape.color[i] * sa + [cr, cg, cb][i] * ca * (1 - sa)) / out);
            ca = out;
          }
          r += cr * ca;
          g += cg * ca;
          b += cb * ca;
          a += ca;
        }
      }
      const offset = py * (size * 4 + 1) + 1 + px * 4;
      raw[offset] = a ? Math.round(r / a) : 0;
      raw[offset + 1] = a ? Math.round(g / a) : 0;
      raw[offset + 2] = a ? Math.round(b / a) : 0;
      raw[offset + 3] = Math.round((a / SAMPLES ** 2) * 255);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RVBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------ Archive ZIP ------------------------------ */

/** Tous les fichiers du dossier et de ses sous-dossiers. */
function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

function zip(dir) {
  const DATE = (1 << 5) | 1 | ((2026 - 1980) << 9); // date fixe : archive identique d'une construction à l'autre
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const path of files(dir).sort()) {
    const name = Buffer.from(relative(dir, path).replaceAll('\\', '/'));
    const data = readFileSync(path);
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // noms en UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/* ------------------------------ Construction ------------------------------ */

const OUT = join(ROOT, 'build', 'extension');
rmSync(OUT, { recursive: true, force: true });
cpSync(join(SOURCE, 'static'), OUT, { recursive: true });

mkdirSync(join(OUT, 'icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) writeFileSync(join(OUT, 'icons', `icon-${size}.png`), icon(size));

await build({
  entryPoints: ['popup', 'background', 'badges'].map((name) => ({ in: join(SOURCE, 'src', `${name}.ts`), out: name })),
  outdir: OUT,
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115'],
  legalComments: 'none',
  logLevel: 'warning',
});

const common = JSON.parse(readFileSync(join(SOURCE, 'static', 'manifest.json'), 'utf8'));
const hasDist = existsSync(join(ROOT, 'dist')); // l'interface n'est pas construite : rien à servir
mkdirSync(join(ROOT, 'release'), { recursive: true });
for (const target of TARGETS) {
  const dir = join(ROOT, 'build', target.dir);
  if (dir !== OUT) {
    rmSync(dir, { recursive: true, force: true });
    cpSync(OUT, dir, { recursive: true });
  }
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify({ ...common, version, ...target.manifest }, null, 2)}\n`);
  const archive = zip(dir);
  writeFileSync(join(ROOT, 'release', target.archive), archive);
  if (hasDist && target.archive === ARCHIVE) writeFileSync(join(ROOT, 'dist', ARCHIVE), archive);
  console.info(`✓ extension ${version} : ${relative(ROOT, dir)} et ${target.archive} (${Math.round(archive.length / 1024)} Ko)`);
}

#!/usr/bin/env node
// Icônes de l'application de bureau, tirées de public/favicon.svg. À relancer si le logo change.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const logo = readFileSync(join(ROOT, 'public', 'favicon.svg'), 'utf8');
// Barre des menus macOS : seule la transparence compte (image « Template »).
const template = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="4" y="5" width="6.5" height="22" rx="2" fill="#000" fill-opacity=".5"/>
  <rect x="12.75" y="5" width="6.5" height="15" rx="2" fill="#000" fill-opacity=".75"/>
  <rect x="21.5" y="5" width="6.5" height="9" rx="2" fill="#000"/>
</svg>`;

/** Tailles que Windows choisit selon l'échelle d'affichage (barre des tâches, Alt+Tab, Explorateur). */
const ICO_SIZES = [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256];

function rects(svg) {
  return [...svg.matchAll(/<rect\b([^>]*)\/>/g)].map(([, attrs]) =>
    Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])),
  );
}

/**
 * Le logo (un fond arrondi et trois barres, sur une grille de 32) redessiné pour `size` pixels.
 * Chaque bord tombe sur un pixel entier : réduit depuis une grande image, il serait flou.
 */
function pixelPerfect(svg, size) {
  const all = rects(svg);
  const background = all.find((r) => r.width === '32' && r.height === '32');
  const bars = all.filter((r) => r !== background);
  if (bars.length !== 3) throw new Error('Logo inattendu : trois barres attendues');
  const scale = size / 32;
  const num = (value) => Number(value);
  const width = Math.max(1, Math.round(num(bars[0].width) * scale));
  const gap = Math.max(1, Math.round((num(bars[1].x) - num(bars[0].x) - num(bars[0].width)) * scale));
  const left = Math.floor((size - 3 * width - 2 * gap) / 2);
  const top = Math.round(num(bars[0].y) * scale);
  const round = (value) => Number(value.toFixed(2));
  const paint = (r) => `fill="${r.fill}"${r['fill-opacity'] ? ` fill-opacity="${r['fill-opacity']}"` : ''}`;
  const shapes = bars.map((bar, i) => {
    const height = Math.max(width, Math.round(num(bar.height) * scale));
    const radius = round(Math.min(num(bar.rx ?? 0) * scale, width / 2));
    return `<rect x="${left + i * (width + gap)}" y="${top}" width="${width}" height="${height}" rx="${radius}" ${paint(bar)}/>`;
  });
  const back = background ? `<rect width="${size}" height="${size}" rx="${round(num(background.rx ?? 0) * scale)}" ${paint(background)}/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${back}${shapes.join('')}</svg>`;
}

/** Fichier .ico à images PNG (Windows Vista et suivants). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  const src = `data:image/svg+xml;base64,${Buffer.from(pixelPerfect(svg, size)).toString('base64')}`;
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style><img src="${src}" width="${size}" height="${size}">`);
  await page.locator('img').evaluate((img) => img.decode());
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

function save(file, data, detail) {
  const target = join(ROOT, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  console.info(`${file} (${detail})`);
}

const outputs = [
  // electron-builder en tire le .icns (macOS) et les icônes du .deb.
  { file: 'desktop/resources/icon.png', svg: logo, size: 1024 },
  // Fenêtre sous Linux.
  { file: 'desktop/icons/icon.png', svg: logo, size: 256 },
  // Zone de notification sous Linux.
  { file: 'desktop/icons/tray.png', svg: logo, size: 16 },
  { file: 'desktop/icons/tray@2x.png', svg: logo, size: 32 },
  { file: 'desktop/icons/trayTemplate.png', svg: template, size: 16 },
  { file: 'desktop/icons/trayTemplate@2x.png', svg: template, size: 32 },
];
for (const { file, svg, size } of outputs) save(file, await render(svg, size), `${size} px`);

// Windows : programme, installateur, fenêtre et zone de notification.
const images = [];
for (const size of ICO_SIZES) images.push({ size, png: await render(logo, size) });
save('desktop/icons/icon.ico', ico(images), `${ICO_SIZES.join(', ')} px`);
await browser.close();

#!/usr/bin/env node
// Icônes de l'application de bureau, tirées de public/favicon.svg. À relancer si le logo change.
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const logo = readFileSync(join(ROOT, 'public', 'favicon.svg'), 'utf8');
// Barre des menus macOS : seule la transparence compte (image « Template »).
const template = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="4" y="5" width="6.5" height="22" rx="2" fill="#000" fill-opacity=".5"/>
  <rect x="12.75" y="5" width="6.5" height="15" rx="2" fill="#000" fill-opacity=".75"/>
  <rect x="21.5" y="5" width="6.5" height="9" rx="2" fill="#000"/>
</svg>`;

const outputs = [
  // electron-builder en tire les .ico et .icns.
  { file: 'desktop/resources/icon.png', svg: logo, size: 1024 },
  // Fenêtre sous Linux.
  { file: 'desktop/icons/icon.png', svg: logo, size: 256 },
  { file: 'desktop/icons/tray.png', svg: logo, size: 16 },
  { file: 'desktop/icons/tray@2x.png', svg: logo, size: 32 },
  { file: 'desktop/icons/trayTemplate.png', svg: template, size: 16 },
  { file: 'desktop/icons/trayTemplate@2x.png', svg: template, size: 32 },
];

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { file, svg, size } of outputs) {
  await page.setViewportSize({ width: size, height: size });
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style><img src="${src}" width="${size}" height="${size}">`);
  await page.locator('img').evaluate((img) => img.decode());
  const target = join(ROOT, file);
  mkdirSync(join(target, '..'), { recursive: true });
  await page.screenshot({ path: target, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  console.info(`${file} (${size} px)`);
}
await browser.close();

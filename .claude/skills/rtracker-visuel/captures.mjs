// Captures de contrôle de l'interface, sur données fictives. Prérequis : npm run build.
// Usage : node .claude/skills/rtracker-visuel/captures.mjs parametres assistant:2 [--tout] [--palette=ocean] [--sortie=dossier]
// « assistant:2 » ouvre le deuxième onglet de la page. « accueil » est le tableau de bord.
/* global document, getComputedStyle, Node */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const PAGES = ['accueil', 'pipeline', 'candidatures', 'statistiques', 'assistant', 'cv', 'tri', 'idees', 'import', 'parametres', 'a-propos'];
/** PALETTES, src/lib/theme.tsx. */
const PALETTES = ['ardoise', 'foret', 'ocean', 'lagon', 'indigo', 'amethyste', 'framboise', 'corail', 'ambre', 'graphite'];
const DEFAULT_OUTPUT = join(ROOT, 'test-results', 'visuel');
const SIZES = {
  grand: { width: 1440, height: 900 },
  // Taille minimale de la fenêtre de bureau (MIN_SIZE, desktop/window.ts).
  petit: { width: 420, height: 500 },
};
const USUAL = ['fr-clair-grand', 'fr-sombre-grand', 'en-clair-grand', 'fr-sombre-petit'];
const EVERY = ['fr', 'en'].flatMap((lang) => ['clair', 'sombre'].flatMap((theme) => Object.keys(SIZES).map((size) => `${lang}-${theme}-${size}`)));
const MAX_HEIGHT = 4000;
const MIN_CONTRAST = 3;
/** Variantes traitées en même temps : assez pour aller vite sans saturer l'ordinateur. */
const PARALLEL = 4;

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const targets = args.filter((arg) => !arg.startsWith('--')).map((arg) => {
  const [name, tab] = arg.split(':');
  return { name, tab: tab === undefined ? null : Number(tab) };
});
const unknown = targets.filter(({ name, tab }) => !PAGES.includes(name) || (tab !== null && !(tab >= 1)));
if (targets.length === 0 || unknown.length > 0) {
  console.error(`Indiquez au moins une page parmi : ${PAGES.join(', ')} (« page:2 » pour son deuxième onglet).`);
  process.exit(2);
}
// Une option sans valeur est refusée : « --sortie= » désignerait la racine du dépôt.
const badOption = args.find((arg) => arg.startsWith('--') && !/^--(tout|palette=.+|sortie=.+)$/.test(arg));
if (badOption) {
  console.error(`Option inconnue ou sans valeur : ${badOption}. Options : --tout, --palette=<nom>, --sortie=<dossier>.`);
  process.exit(2);
}
const palette = option('palette');
if (palette && !PALETTES.includes(palette)) {
  console.error(`Palette inconnue : ${palette}. Palettes : ${PALETTES.join(', ')}.`);
  process.exit(2);
}
if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
  console.error('dist/ est absent : lancez d’abord « npm run build ».');
  process.exit(2);
}
const chosen = option('sortie');
const output = chosen ? resolve(ROOT, chosen) : DEFAULT_OUTPUT;

/** Port libre : plusieurs contrôles peuvent tourner en parallèle. */
function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

/** Contrôles qu'une capture ne montre pas bien. Exécuté dans la page. */
function inspect(minContrast) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = (color) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, bottom) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
  const luminance = (color) => {
    const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  const WHITE = [255, 255, 255, 1];
  /** Fond réel derrière un élément, ou null derrière une image ou un dégradé. */
  const backdrop = (element) => {
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      const color = rgba(style.backgroundColor);
      layers.push(color);
      if (color[3] === 1) break;
    }
    return layers.reduceRight((below, layer) => over(layer, below), WHITE);
  };
  const problems = new Set();
  const report = (kind, element, ratio, name = element.textContent) => {
    const text = name.trim().replace(/\s+/g, ' ').slice(0, 60);
    problems.add(`${kind} : « ${text} » (contraste ${ratio.toFixed(1)})`);
  };

  for (const element of document.querySelectorAll('body *')) {
    if (element.closest('[aria-hidden="true"], [disabled], svg, option, select')) continue;
    if (![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim() !== '')) continue;
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = element.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    const behind = backdrop(element);
    if (behind === null) continue;
    const ratio = contrast(over(rgba(getComputedStyle(element).color), behind), behind);
    if (ratio < minContrast) report('Texte peu lisible', element, ratio);
  }

  // Le système dessine la liste ouverte d'un <select> : elle n'apparaît sur aucune capture.
  for (const select of document.querySelectorAll('select')) {
    const item = select.options[0];
    if (!item) continue;
    const layers = [rgba(getComputedStyle(item).backgroundColor), rgba(getComputedStyle(select).backgroundColor)];
    let base = WHITE;
    if (layers.every((layer) => layer[3] === 0)) {
      const probe = document.createElement('i');
      probe.style.cssText = 'position:absolute;background:Canvas';
      select.after(probe);
      base = rgba(getComputedStyle(probe).backgroundColor);
      probe.remove();
    }
    const behind = layers.reduceRight((below, layer) => over(layer, below), base);
    const ratio = contrast(over(rgba(getComputedStyle(item).color), behind), behind);
    if (ratio < minContrast) report('Liste déroulante peu lisible', select, ratio, select.ariaLabel ?? select.labels[0]?.textContent);
  }

  const scrollers = [document.documentElement, document.querySelector('main')].filter(Boolean);
  if (scrollers.some((node) => node.scrollWidth > node.clientWidth + 1)) problems.add('Défilement horizontal de la page');
  return [...problems];
}

const port = await freePort();
const base = `http://localhost:${port}`;
const token = randomBytes(32).toString('hex');
/** Dossier temporaire du serveur : sous Windows, il est arrêté sans pouvoir supprimer sa base de démonstration. */
const serverTemp = mkdtempSync(join(tmpdir(), 'r-tracker-visuel-'));
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'server/index.ts', '--demo'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(port), STAGE_NOTIFICATIONS: 'off', STAGE_API_TOKEN: token, TEMP: serverTemp, TMP: serverTemp, TMPDIR: serverTemp },
  stdio: ['ignore', 'ignore', 'inherit'],
});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) break;
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // pas encore démarré
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error('Le serveur de démonstration n’a pas démarré.');
}

let browser;
let found = 0;

/** Toutes les pages demandées dans une variante, par exemple « fr-sombre-grand ». */
async function capture(variant) {
  const [lang, theme, size] = variant.split('-');
  const context = await browser.newContext({ locale: lang === 'fr' ? 'fr-FR' : 'en-US', viewport: SIZES[size], reducedMotion: 'reduce' });
  await context.addInitScript((stored) => {
    for (const [key, value] of Object.entries(stored)) localStorage.setItem(`r-tracker:${key}`, value);
  }, { session: token, lang, theme: theme === 'clair' ? 'light' : 'dark', ...(palette ? { palette } : {}) });
  const shots = [];
  for (const { name, tab } of targets) {
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (error) => problems.push(`Erreur JavaScript : ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`Console : ${message.text()}`);
    });
    await page.goto(`${base}/${name === 'accueil' ? '' : name}`);
    await page.waitForLoadState('networkidle');
    if (tab !== null) await page.getByRole('main').getByRole('tab').nth(tab - 1).click();
    // La page défile dans <main> : on agrandit la fenêtre pour tout voir.
    const hidden = await page.evaluate(() => {
      const main = document.querySelector('main');
      return main ? main.scrollHeight - main.clientHeight : 0;
    });
    if (hidden > 0) await page.setViewportSize({ width: SIZES[size].width, height: Math.min(SIZES[size].height + hidden, MAX_HEIGHT) });
    await page.waitForTimeout(500);
    problems.push(...await page.evaluate(inspect, MIN_CONTRAST));
    const file = join(output, `${name}${tab === null ? '' : `-onglet${tab}`}-${variant}.png`);
    await page.screenshot({ path: file });
    shots.push({ file, problems });
    await page.close();
  }
  await context.close();
  return shots;
}

try {
  await waitForServer();
  // Seul le dossier par défaut est vidé : un dossier choisi peut contenir autre chose.
  if (!chosen) rmSync(DEFAULT_OUTPUT, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  const variants = args.includes('--tout') ? EVERY : USUAL;
  const results = new Map();
  const queue = [...variants];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let variant = queue.shift(); variant; variant = queue.shift()) results.set(variant, await capture(variant));
  }));
  for (const { file, problems } of variants.flatMap((variant) => results.get(variant))) {
    console.info(file);
    for (const problem of problems) console.info(`  ! ${problem}`);
    found += problems.length;
  }
  console.info(found === 0 ? 'Aucun problème détecté automatiquement. Regardez les captures.' : `${found} point(s) à vérifier.`);
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
  }
  rmSync(serverTemp, { recursive: true, force: true, maxRetries: 5 });
}

import type { RecapExit, RecapStage, RecapStep } from '@shared/recap';

export const RECAP_WIDTH = 1200;
export const RECAP_HEIGHT = 675;

const TOP = 175;
const LEFT = 60;
const COLUMN = 236;
const NODE = 14;
/** Hauteur de l'ensemble des candidatures envoyées : la plus grande qui tient dans l'image. */
const MAX_SCALE = 400;
const MIN_SCALE = 200;
const BOTTOM = RECAP_HEIGHT - 60;
const GAP = 12;
/** Place d'une étiquette sur deux lignes, même pour une seule candidature. */
const SLOT = 42;

const INK = '#151a22';
const MUTED = '#5b6472';
const ACCENT = '#1d64d8';
const NEUTRAL = '#9aa2ae';
/** Polices du système : une image ne charge pas celles de l'application. */
const FONT = "'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

export interface RecapTexts {
  title: string;
  headline: string;
  footer: string;
  stages: Record<RecapStage, string>;
  exits: Record<RecapExit, string>;
}

const escape = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function link(x1: number, y1: number, x2: number, y2: number, height: number, color: string): string {
  const mid = (x1 + x2) / 2;
  const top = `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
  return `<path d="${top} L${x2},${y2 + height} C${mid},${y2 + height} ${mid},${y1 + height} ${x1},${y1 + height} Z" fill="${color}" fill-opacity="0.22"/>`;
}

function node(x: number, y: number, height: number, color: string): string {
  return `<rect x="${x}" y="${y}" width="${NODE}" height="${height}" rx="3" fill="${color}"/>`;
}

function label(x: number, y: number, count: number, name: string): string {
  // Contour blanc : l'étiquette reste lisible au-dessus d'un ruban.
  const halo = 'paint-order="stroke" stroke="#ffffff" stroke-width="5" stroke-linejoin="round"';
  return `<text x="${x}" y="${y + 18}" font-size="22" font-weight="600" fill="${INK}" ${halo}>${count}</text>`
    + `<text x="${x}" y="${y + 38}" font-size="16" fill="${MUTED}" ${halo}>${escape(name)}</text>`;
}

/** Rubans de l'envoi à la réponse finale ; dessous, ce que sont devenues les autres. */
function drawing(steps: readonly RecapStep[], texts: RecapTexts, scale: number): { body: string; bottom: number } {
  const sent = steps[0]?.count ?? 0;
  const heightOf = (count: number) => (sent === 0 ? 0 : Math.max((count / sent) * scale, 3));
  let bottom = TOP;
  const links: string[] = [];
  const marks: string[] = [];

  steps.forEach((step, i) => {
    if (step.count === 0) return;
    const x = LEFT + i * COLUMN;
    const height = heightOf(step.count);
    bottom = Math.max(bottom, TOP + Math.max(height, SLOT));
    marks.push(node(x, TOP, height, ACCENT), label(x + NODE + 8, TOP, step.count, texts.stages[step.stage]));

    const next = steps[i + 1]?.count ?? 0;
    const target = x + COLUMN;
    let from = TOP;
    let to = TOP;
    if (next > 0) {
      links.push(link(x + NODE, from, target, to, heightOf(next), ACCENT));
      from += heightOf(next);
      to += Math.max(heightOf(next), SLOT) + GAP;
    }
    for (const { exit, count } of step.exits) {
      const h = heightOf(count);
      links.push(link(x + NODE, Math.min(from, TOP + height - h), target, to, h, NEUTRAL));
      marks.push(node(target, to, h, NEUTRAL), label(target + NODE + 8, to, count, texts.exits[exit]));
      from += h;
      bottom = Math.max(bottom, to + Math.max(h, SLOT));
      to += Math.max(h, SLOT) + GAP;
    }
  });

  return { body: links.join('') + marks.join(''), bottom };
}

export function recapSvg(steps: readonly RecapStep[], texts: RecapTexts): string {
  let scale = MAX_SCALE;
  let drawn = drawing(steps, texts, scale);
  while (drawn.bottom > BOTTOM && scale > MIN_SCALE) {
    scale -= 10;
    drawn = drawing(steps, texts, scale);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${RECAP_WIDTH}" height="${RECAP_HEIGHT}" viewBox="0 0 ${RECAP_WIDTH} ${RECAP_HEIGHT}" font-family="${escape(FONT)}">`
    + `<rect width="100%" height="100%" fill="#ffffff"/>`
    + `<text x="${LEFT}" y="70" font-size="22" fill="${MUTED}">${escape(texts.title)}</text>`
    + `<text x="${LEFT}" y="118" font-size="38" font-weight="700" fill="${INK}">${escape(texts.headline)}</text>`
    + drawn.body
    + `<text x="${RECAP_WIDTH - LEFT}" y="${RECAP_HEIGHT - 28}" text-anchor="end" font-size="16" fill="${MUTED}">${escape(texts.footer)}</text>`
    + '</svg>';
}

export const svgDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

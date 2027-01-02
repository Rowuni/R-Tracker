import type { Tone } from './layout';

/** Une page dessinée : quatre octets par pixel (rouge, vert, bleu, opacité). */
export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

export interface PixelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Vide normal : des espaces ou des points de suite qui servent à aligner. */
  gap?: number;
}

const linear = Array.from({ length: 256 }, (_, value) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const luminance = ({ data }: Pixels, at: number): number => 0.2126 * linear[data[at]] + 0.7152 * linear[data[at + 1]] + 0.0722 * linear[data[at + 2]];
/** Contraste au sens des règles d'accessibilité, de 1 (identiques) à 21. */
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** En dessous, l'œil ne distingue pas le texte du fond. */
const HIDDEN = 1.12;
/** Les lettres fines sont lissées : le contraste mesuré est plus faible que celui des couleurs choisies. */
const FAINT = 1.9;
/** L'encre d'un texte couvre au moins cette part de sa ligne. */
const INK = 0.02;

function wholeTone(pixels: Pixels, box: PixelBox): Tone | undefined {
  const left = Math.max(0, Math.floor(box.left));
  const right = Math.min(pixels.width, Math.ceil(box.right));
  const top = Math.max(0, Math.floor(box.top));
  const bottom = Math.min(pixels.height, Math.ceil(box.bottom));
  // Écrit hors de la page.
  if (right - left < 1 || bottom - top < 1) return 'hidden';
  const values: number[] = [];
  for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) values.push(luminance(pixels, (y * pixels.width + x) * 4));
  values.sort((a, b) => a - b);
  const background = values[Math.floor(values.length / 2)];
  const edge = Math.floor(values.length * INK);
  const ink = Math.max(contrast(background, values[edge]), contrast(background, values[values.length - 1 - edge]));
  if (ink < HIDDEN) return 'hidden';
  return ink < FAINT ? 'faint' : undefined;
}

/** Le cadre d'un texte va de la ligne de base au haut des minuscules accentuées : les trois quarts de sa taille. */
export const BOX_SHARE = 0.75;
/** Vide suspect, en taille de caractère : huit lettres environ, où un texte visible laisse toujours de l'encre. */
const SUSPECT = 4;

/**
 * Le texte écrit dans ce cadre se voit-il ? Compare l'encre au fond, quelle que soit la façon de le cacher.
 * Une partie de ligne cachée à côté d'un texte visible compte aussi.
 */
export function toneOf(pixels: Pixels, box: PixelBox): Tone | undefined {
  const tone = wholeTone(pixels, box);
  if (tone !== undefined) return tone;
  const size = (box.bottom - box.top) / BOX_SHARE;
  let blank = 0;
  for (let left = box.left; left + size <= box.right + 1; left += size) {
    blank = wholeTone(pixels, { ...box, left, right: left + size }) === 'hidden' ? blank + size : 0;
    if (blank >= SUSPECT * size + (box.gap ?? 0)) return 'hidden';
  }
  return undefined;
}

/** Écart dû aux arrondis du dessin, pas à des lettres. */
const SAME = 0.005;

/** Ce cadre est identique sur la page dessinée sans son texte : quelque chose le recouvre. */
export function isCovered(pixels: Pixels, bare: Pixels, box: PixelBox): boolean {
  const [left, right] = [Math.max(0, Math.floor(box.left)), Math.min(pixels.width, Math.ceil(box.right))];
  const [top, bottom] = [Math.max(0, Math.floor(box.top)), Math.min(pixels.height, Math.ceil(box.bottom))];
  let changed = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const at = (y * pixels.width + x) * 4;
      if (contrast(luminance(pixels, at), luminance(bare, at)) > HIDDEN) changed += 1;
    }
  }
  return changed <= SAME * (right - left) * (bottom - top);
}

const DARK = 0.15;
const STEP = 7;

/** Plus de la moitié de la page est sombre. */
export function isDark(pixels: Pixels): boolean {
  let dark = 0;
  let total = 0;
  for (let y = 0; y < pixels.height; y += STEP) {
    for (let x = 0; x < pixels.width; x += STEP) {
      total += 1;
      if (luminance(pixels, (y * pixels.width + x) * 4) < DARK) dark += 1;
    }
  }
  return dark * 2 > total;
}

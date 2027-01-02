import { withoutDates } from './dates';
import { headingOf } from './parse';

/** Un morceau de texte d'une page PDF. L'origine est en bas à gauche. */
export interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Mesuré sur la page dessinée : invisible, ou trop pâle. */
  tone?: Tone;
}

export type Tone = 'hidden' | 'faint';

interface Segment {
  text: string;
  start: number;
  end: number;
  y: number;
  height: number;
  hidden: number;
  faint: number;
}

export interface PageLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  tone?: Tone;
  /** Alignée avec ses voisines sur plusieurs colonnes. */
  grid: boolean;
}

export interface PageText {
  lines: string[];
  columns: boolean;
  details: PageLine[];
  /** Première ligne de la deuxième colonne. */
  columnStart: number | null;
}

/** Écart, en hauteur de caractère, qui sépare deux mots, puis deux blocs. */
const WORD_GAP = 0.15;
const BLOCK_GAP = 1;
/** Au-delà, les deux blocs disent des choses différentes : « 69003 Lyon · Permis B ». */
const APART_GAP = 2;
const SAME_ROW = 0.4;

function rowsOf(items: readonly TextItem[]): TextItem[][] {
  const rows: TextItem[][] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - item.y) <= SAME_ROW * Math.max(row[0].height, item.height)) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

/** Deux colonnes très proches : un texte qui commence où tant d'autres commencent ne continue pas celui de gauche. Une puce, si. */
const WORDS = /\p{L}{2}/u;

function segmentsOf(row: readonly TextItem[], starts: ReadonlySet<number> = new Set()): Segment[] {
  const segments: Segment[] = [];
  for (const { text, x, y, width, height, tone } of row) {
    const hidden = tone === 'hidden' ? text.trim().length : 0;
    const faint = tone === 'faint' ? text.trim().length : 0;
    const last = segments.at(-1);
    const gap = last ? x - last.end : Infinity;
    const apart = last !== undefined && gap > WORD_GAP * height && starts.has(Math.round(x)) && WORDS.test(last.text);
    if (last && gap <= BLOCK_GAP * height && !apart) {
      last.text += gap > WORD_GAP * height && !/\s$/.test(last.text) && !/^\s/.test(text) ? ` ${text}` : text;
      last.end = Math.max(last.end, x + width);
      last.height = Math.max(last.height, height);
      last.hidden += hidden;
      last.faint += faint;
    } else {
      segments.push({ text, start: x, end: x + width, y, height, hidden, faint });
    }
  }
  return segments;
}

const charsOf = (segments: readonly Segment[]): number => segments.reduce((sum, s) => sum + s.text.length, 0);

const MIN_SIDE_ROWS = 4;
/** Une barre latérale peut contenir peu de texte. */
const MIN_SIDE_SHARE = 0.05;
/** Des lieux ou des notes, chacun sur la ligne qu'il complète, ne forment une colonne que s'ils pèsent davantage. */
const MIN_ALIGNED_SHARE = 0.12;
const MOSTLY = 0.6;
const MAX_CROSSING_SHARE = 0.25;

/** Abscisse de la gouttière entre deux colonnes, ou null si la page n'en a qu'une. */
function findGutter(all: readonly Segment[]): number | null {
  // Les dates d'une expérience sont souvent en marge ou alignées à droite, sur la ligne qu'elles datent.
  const segments = all.filter((segment) => withoutDates(segment.text) !== '');
  const total = charsOf(segments);
  let best: { x: number; crossing: number } | null = null;
  for (const x of new Set(segments.map((s) => s.start - 1))) {
    const left = segments.filter((s) => s.end <= x);
    const right = segments.filter((s) => s.start > x);
    if (left.length < MIN_SIDE_ROWS || right.length < MIN_SIDE_ROWS) continue;
    const [small, large] = charsOf(left) < charsOf(right) ? [left, right] : [right, left];
    const rows = new Set(large.map((s) => s.y));
    const aligned = small.filter((s) => rows.has(s.y)).length > MOSTLY * small.length;
    if (charsOf(small) < (aligned ? MIN_ALIGNED_SHARE : MIN_SIDE_SHARE) * total) continue;
    // Côte à côte, et non l'une au-dessus de l'autre.
    const lowest = Math.max(Math.min(...left.map((s) => s.y)), Math.min(...right.map((s) => s.y)));
    const highest = Math.min(Math.max(...left.map((s) => s.y)), Math.max(...right.map((s) => s.y)));
    const beside = (side: readonly Segment[]) => side.filter((s) => s.y >= lowest && s.y <= highest).length;
    if (beside(left) < MIN_SIDE_ROWS - 1 || beside(right) < MIN_SIDE_ROWS - 1) continue;
    const crossing = total - charsOf(left) - charsOf(right);
    if (crossing <= MAX_CROSSING_SHARE * total && (best === null || crossing < best.crossing)) best = { x, crossing };
  }
  return best?.x ?? null;
}

/** Le nom, écrit en plus grand, ouvre le CV même quand une barre latérale est à sa gauche. */
const NAME_RATIO = 1.2;
const tallest = (segments: readonly Segment[]): number => Math.max(0, ...segments.map((s) => s.height));

/** Quelques mots cachés au milieu d'une ligne suffisent à la signaler. */
const MIN_TONE_CHARS = 8;
const toned = (chars: number, text: string): boolean => chars >= MIN_TONE_CHARS || chars * 2 > text.trim().length;

function joinRows(segments: readonly Segment[], grid: ReadonlySet<number>): PageLine[] {
  const rows: { text: string; parts: Segment[] }[] = [];
  for (const segment of segments) {
    const row = rows.at(-1);
    const last = row?.parts.at(-1);
    // Un titre de rubrique dans la marge, à côté de son contenu : il garde sa propre ligne.
    const beside = last?.y === segment.y && row?.parts.length === 1 && segment.start - last.end > APART_GAP * segment.height && headingOf(last.text) !== null;
    if (row && last?.y === segment.y && !beside) {
      row.text += `${segment.start - last.end > APART_GAP * segment.height ? ' · ' : ' '}${segment.text}`;
      row.parts.push(segment);
    } else {
      rows.push({ text: segment.text, parts: [segment] });
    }
  }
  return rows.map(({ text, parts }) => {
    const x = Math.min(...parts.map((part) => part.start));
    const sum = (tone: Tone) => parts.reduce((total, part) => total + part[tone], 0);
    const tone = toned(sum('hidden'), text) ? 'hidden' : toned(sum('faint'), text) ? 'faint' : undefined;
    return {
      text, x, y: parts[0].y, width: Math.max(...parts.map((part) => part.end)) - x, height: tallest(parts),
      ...(tone && { tone }), grid: grid.has(parts[0].y),
    };
  });
}

const MIN_GRID_ROWS = 3;
const ALIGNED = 3;

/** Deux blocs courts, « Anglais … C1 », se lisent très bien ligne par ligne. Trois, ou deux phrases côte à côte, se mélangent. */
const PHRASE = 25;
const mixes = (row: readonly Segment[]): boolean => row.length > 2 || row.every((segment) => segment.text.trim().length >= PHRASE);

/** Lignes qui se suivent et dont le deuxième bloc commence au même endroit : une liste en colonnes. Pas des dates en marge. */
function gridRows(rows: readonly (readonly Segment[])[]): Set<number> {
  const found = new Set<number>();
  let run: (readonly Segment[])[] = [];
  const close = () => {
    if (run.length >= MIN_GRID_ROWS) for (const [first] of run) found.add(first.y);
    run = [];
  };
  for (const row of rows) {
    const second = row.length > 1 && mixes(row) && row.every((segment) => withoutDates(segment.text) !== '') && row[1].start - row[0].end > APART_GAP * row[1].height ? row[1] : null;
    if (second === null || (run.length > 0 && Math.abs(run[0][1].start - second.start) > ALIGNED)) close();
    if (second !== null) run.push(row);
  }
  close();
  return found;
}

/** Abscisses où commencent plusieurs blocs : les bords des colonnes. */
function edgesOf(segments: readonly Segment[]): Set<number> {
  const counts = new Map<number, number>();
  for (const { start } of segments) counts.set(Math.round(start), (counts.get(Math.round(start)) ?? 0) + 1);
  return new Set([...counts].filter(([, count]) => count >= MIN_SIDE_ROWS).map(([x]) => x));
}

/** Remet une page dans l'ordre de lecture : une colonne après l'autre, entre deux lignes pleine largeur. */
export function pageText(items: readonly TextItem[]): PageText {
  const pieces = rowsOf(items.filter((item) => item.text.trim() !== '' && item.height > 0));
  const edges = edgesOf(pieces.flatMap((row) => segmentsOf(row)));
  const rows = pieces.map((row) => segmentsOf(row, edges).map((segment) => ({ ...segment, y: row[0].y })));
  const segments = rows.flat();
  const gutter = findGutter(segments);
  const textOf = (details: readonly PageLine[]) => details.map((line) => line.text);
  if (gutter === null) {
    const details = joinRows(segments, gridRows(rows));
    return { lines: textOf(details), details, columns: false, columnStart: null };
  }

  const none: ReadonlySet<number> = new Set();
  const details: PageLine[] = [];
  let columnStart: number | null = null;
  let left: Segment[] = [];
  let right: Segment[] = [];
  const flush = () => {
    const [first, second] = (tallest(right) > NAME_RATIO * tallest(left) ? [right, left] : [left, right]).map((column) => joinRows(column, none));
    if (columnStart === null && first.length > 0 && second.length > 0) columnStart = details.length + first.length;
    details.push(...first, ...second);
    left = [];
    right = [];
  };
  for (const segment of segments) {
    if (segment.end <= gutter) left.push(segment);
    else if (segment.start > gutter) right.push(segment);
    else {
      flush();
      details.push(...joinRows([segment], none));
    }
  }
  flush();
  return { lines: textOf(details), details, columns: true, columnStart };
}

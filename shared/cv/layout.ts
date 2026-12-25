import { withoutDates } from './dates';

/** Un morceau de texte d'une page PDF. L'origine est en bas à gauche. */
export interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Segment {
  text: string;
  start: number;
  end: number;
  y: number;
  height: number;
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

function segmentsOf(row: readonly TextItem[]): Segment[] {
  const segments: Segment[] = [];
  for (const { text, x, y, width, height } of row) {
    const last = segments.at(-1);
    const gap = last ? x - last.end : Infinity;
    if (last && gap <= BLOCK_GAP * height) {
      last.text += gap > WORD_GAP * height && !/\s$/.test(last.text) && !/^\s/.test(text) ? ` ${text}` : text;
      last.end = Math.max(last.end, x + width);
      last.height = Math.max(last.height, height);
    } else {
      segments.push({ text, start: x, end: x + width, y, height });
    }
  }
  return segments;
}

const charsOf = (segments: readonly Segment[]): number => segments.reduce((sum, s) => sum + s.text.length, 0);

const MIN_SIDE_ROWS = 4;
/** Des lieux ou des notes alignés à droite ne forment pas une colonne : ils pèsent bien moins. */
const MIN_SIDE_SHARE = 0.12;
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
    if (Math.min(charsOf(left), charsOf(right)) < MIN_SIDE_SHARE * total) continue;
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

function joinRows(segments: readonly Segment[]): string[] {
  const lines: string[] = [];
  let last: Segment | null = null;
  for (const segment of segments) {
    if (last?.y === segment.y) lines[lines.length - 1] += `${segment.start - last.end > APART_GAP * segment.height ? ' · ' : ' '}${segment.text}`;
    else lines.push(segment.text);
    last = segment;
  }
  return lines;
}

/** Remet une page dans l'ordre de lecture : une colonne après l'autre, entre deux lignes pleine largeur. */
export function pageText(items: readonly TextItem[]): { lines: string[]; columns: boolean } {
  const rows = rowsOf(items.filter((item) => item.text.trim() !== '' && item.height > 0))
    .map((row) => segmentsOf(row).map((segment) => ({ ...segment, y: row[0].y })));
  const segments = rows.flat();
  const gutter = findGutter(segments);
  if (gutter === null) return { lines: joinRows(segments), columns: false };

  const lines: string[] = [];
  let left: Segment[] = [];
  let right: Segment[] = [];
  const flush = () => {
    const columns = tallest(right) > NAME_RATIO * tallest(left) ? [right, left] : [left, right];
    lines.push(...columns.flatMap(joinRows));
    left = [];
    right = [];
  };
  for (const segment of segments) {
    if (segment.end <= gutter) left.push(segment);
    else if (segment.start > gutter) right.push(segment);
    else {
      flush();
      lines.push(segment.text);
    }
  }
  flush();
  return { lines, columns: true };
}

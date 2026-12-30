import { STEP, type Footing } from './colliders';
import type { Grid } from './voxel';

/** Finesse des emprises : assez pour épouser une façade, assez peu pour rester léger. */
const CELL = 0.25;
/** En dessous, on marche dessus sans y penser ; au-dessus, on passe dessous. */
const [LOW, HEAD] = [0.13, 1.7];
/** Tout ce qui dépasse cette hauteur se vaut : on n'y saute pas. */
const TALL = 2.2;

/** Dessus de ce qui bloque le passage dans une colonne de cubes ; 0 si rien ne gêne. */
function blockedUpTo({ cells, size, origin }: Grid, voxel: number, x: number, z: number): number {
  let top = 0;
  for (let y = 0; y < size[1]; y++) {
    if (cells[x + size[0] * (z + size[2] * y)] === 0) continue;
    const from = (y + origin[1]) * voxel;
    // Les fondations sont sous terre.
    if (from + voxel <= 0) continue;
    // Un auvent ou un feuillage au-dessus de la tête ne gêne pas ; ce qui est posé sur un socle, si.
    if (from > HEAD && from > top + 1e-3) break;
    top = from + voxel;
  }
  return top > LOW ? top : 0;
}

/** Surface vide qu'un rectangle peut couvrir en trop : au plus celle-ci, ou cette part de lui-même. */
const [SPARE, SHARE] = [0.35, 0.1];
/** La même, pour un lieu dont la façade a des recoins où l'on se tient. */
const [TIGHT_SPARE, TIGHT_SHARE] = [0.3, 0];
/** Écart de hauteur sans importance entre deux morceaux réunis. */
const LEVEL = 0.3;
/** Un rebord aussi fin disparaît dans le volume qu'il borde. */
const RIM = 0.3;

/** Vrai si réunir ces deux morceaux ne change pas ce que l'on peut enjamber ou escalader. */
function alike(a: Footing, b: Footing): boolean {
  const [low, high] = a.top < b.top ? [a, b] : [b, a];
  return high.top - low.top <= LEVEL || low.top > TALL || (Math.min(low.w, low.d) <= RIM && Math.min(high.w, high.d) > RIM);
}

/** Le plus petit rectangle qui contient les deux, et ce qu'il couvre en trop. */
function union(a: Footing, b: Footing): { box: Footing; spare: number } {
  const [west, east] = [Math.min(a.x - a.w / 2, b.x - b.w / 2), Math.max(a.x + a.w / 2, b.x + b.w / 2)];
  const [north, south] = [Math.min(a.z - a.d / 2, b.z - b.d / 2), Math.max(a.z + a.d / 2, b.z + b.d / 2)];
  const box = { x: (west + east) / 2, z: (north + south) / 2, w: east - west, d: south - north, top: Math.max(a.top, b.top) };
  const shared = Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2));
  return { box, spare: box.w * box.d - (a.w * a.d + b.w * b.d - shared) };
}

/** `precise` : au plus près des murs. `blocks` : pas plus d'obstacles que cela, sans boucher le chemin de la porte. */
export interface Precision {
  precise?: boolean;
  blocks?: number;
}

/** Deux blocs que l'on peut réunir, et ce que cela couvre en trop. */
interface Pairing {
  with: Footing;
  box: Footing;
  spare: number;
}

/** Marches gardées autour d'un bâtiment simplifié. */
const LEDGES = 3;
/** Demi-largeur du passage laissé devant une porte. */
const DOORWAY = 0.6;
const stops = ({ top }: Footing): boolean => top > STEP;
const covers = (f: Footing, x: number, z: number): boolean => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2;

/** Points par où l'on arrive tout droit, de la rue jusqu'au milieu de la façade. */
function approach(footings: readonly Footing[]): [number, number][] {
  const [front, back] = [Math.max(...footings.map((f) => f.z + f.d / 2)), Math.min(...footings.map((f) => f.z - f.d / 2))];
  const free: [number, number][] = [];
  for (let z = front - CELL / 2; z > back; z -= CELL) {
    const row = [-DOORWAY, 0, DOORWAY].map((x): [number, number] => [x, z]);
    if (row.some(([x]) => footings.some((f) => stops(f) && covers(f, x, z)))) break;
    free.push(...row);
  }
  return free;
}

/**
 * Réunit les rectangles tant que l'on n'y perd presque rien : une façade et ses fenêtres deviennent un seul bloc,
 * une voiture trois ou quatre. Personne ne voit la différence, et chaque pas teste dix fois moins d'obstacles.
 */
export function simplify(footings: readonly Footing[], { precise = false, blocks = Infinity }: Precision = {}): Footing[] {
  const [spareAllowed, share] = precise ? [TIGHT_SPARE, TIGHT_SHARE] : [SPARE, SHARE];
  const boxes = [...footings];
  /** Meilleure réunion de chaque bloc avec un de ceux qui le suivent. Une réunion n'en change que quelques-unes : inutile de tout recalculer. */
  let rows: (Pairing | null)[] | null = null;
  let mood = '';
  const way = blocks < Infinity ? approach(footings) : [];
  for (;;) {
    // Une tour ronde se découpe en dizaines de marches : au-delà du compte, on réunit quand même les plus proches, sans changer une marche en mur.
    const walls = boxes.filter(stops).length;
    const crowded = { walls: walls > blocks, ledges: boxes.length - walls > LEDGES };
    /** Réunion de deux blocs, si elle est permise et meilleure que `than`. */
    const pair = (a: Footing, b: Footing, than: Pairing | null): Pairing | null => {
      const wall = stops(a);
      const forced = wall === stops(b) && (wall ? crowded.walls : blocks < Infinity && crowded.ledges);
      if (!forced && !alike(a, b)) return than;
      const { box, spare } = union(a, b);
      if ((!forced && spare > Math.max(spareAllowed, box.w * box.d * share)) || (than && spare >= than.spare)) return than;
      return stops(box) && way.some(([x, z]) => covers(box, x, z)) ? than : { with: b, box, spare };
    };
    const search = (i: number): Pairing | null => {
      let found: Pairing | null = null;
      for (let j = i + 1; j < boxes.length; j++) found = pair(boxes[i], boxes[j], found);
      return found;
    };
    const now = `${crowded.walls}:${crowded.ledges}`;
    if (!rows || mood !== now) rows = boxes.map((_, i) => search(i));
    mood = now;
    let i = -1;
    rows.forEach((row, k) => { if (row && (i === -1 || row.spare < rows![i]!.spare)) i = k; });
    if (i === -1) return boxes;
    const first: Footing = boxes[i];
    const { with: second, box }: Pairing = rows[i]!;
    const j = boxes.indexOf(second);
    boxes.splice(j, 1);
    rows.splice(j, 1);
    boxes[i] = box;
    rows = rows.map((row, k) => (k === i || row?.with === first || row?.with === second ? search(k) : k < i ? pair(boxes[k], box, row) : row));
  }
}

/** Hauteurs lues dans les cubes, une par case. */
interface Heights {
  tops: Float32Array;
  nx: number;
  nz: number;
  x0: number;
  z0: number;
}
/** Un toit est à la hauteur qu'atteint au moins cette part de sa surface ; plus haut, c'est autre chose qui dépasse. */
const ROOF = 0.35;
/** Ce qui dépasse compte à partir de cette hauteur, et de cette surface : un mât ou une antenne n'arrête personne. */
const [ABOVE, BROAD] = [0.8, 1.2];
/** Étages d'un même bâtiment : un socle, une tour, et ce qui la coiffe. */
const TIERS = 2;

/** Hauteur de toit de ces cases. */
function roofOf(cells: readonly number[], tops: Float32Array): number {
  const sorted = cells.map((cell) => tops[cell]).sort((a, b) => b - a);
  return sorted[Math.floor(sorted.length * ROOF)];
}

/** Réunit les cases qui se touchent. */
function patches(cells: readonly number[], nx: number): number[][] {
  const left = new Set(cells);
  const found: number[][] = [];
  for (const first of cells) {
    if (!left.delete(first)) continue;
    const patch = [first];
    for (const cell of patch) {
      const i = cell % nx;
      for (const next of [i > 0 ? cell - 1 : -1, i < nx - 1 ? cell + 1 : -1, cell - nx, cell + nx]) if (left.delete(next)) patch.push(next);
    }
    found.push(patch);
  }
  return found;
}

/**
 * Ramène un bloc à la hauteur de son toit, et pose dessus ce qui dépasse vraiment. Au sol, rien ne change ;
 * en volant, on ne se cogne pas au-dessus d'un toit, et l'on s'y pose.
 */
function tiers(box: Footing, { tops, nx, nz, x0, z0 }: Heights): Footing[] {
  if (box.top <= TALL) return [box];
  const range = (middle: number, length: number, from: number, count: number) => [Math.max(0, Math.round((middle - length / 2) / CELL) - from), Math.min(count, Math.round((middle + length / 2) / CELL) - from)];
  const [[i0, i1], [j0, j1]] = [range(box.x, box.w, x0, nx), range(box.z, box.d, z0, nz)];
  let cells: number[] = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (tops[i + j * nx] > 0) cells.push(i + j * nx);
  if (cells.length === 0) return [box];
  const base = { ...box, top: roofOf(cells, tops) };
  const stack: Footing[] = [];
  let levels = [{ cells, top: base.top }];
  for (let tier = 0; tier < TIERS; tier++) {
    levels = levels.flatMap(({ cells: under, top }) => {
      cells = under.filter((cell) => tops[cell] > top + ABOVE);
      return patches(cells, nx).filter((patch) => patch.length * CELL * CELL >= BROAD).map((patch) => {
        const [is, js] = [patch.map((cell) => cell % nx), patch.map((cell) => Math.floor(cell / nx))];
        const [west, east, north, south] = [Math.min(...is), Math.max(...is) + 1, Math.min(...js), Math.max(...js) + 1];
        const roof = roofOf(patch, tops);
        stack.push({ x: (x0 + (west + east) / 2) * CELL, z: (z0 + (north + south) / 2) * CELL, w: (east - west) * CELL, d: (south - north) * CELL, top: roof, from: top - STEP });
        return { cells: patch, top: roof };
      });
    });
  }
  return [base, ...stack];
}

/**
 * Emprise d'un objet, tirée de ses cubes : ce qu'on voit est ce qui arrête.
 * Les cases voisines de même hauteur sont réunies en rectangles.
 */
export function footingsOf(grid: Grid, voxel: number, precision: Precision = {}): Footing[] {
  const { size, origin } = grid;
  const [x0, z0] = [Math.floor((origin[0] * voxel) / CELL + 1e-6), Math.floor((origin[2] * voxel) / CELL + 1e-6)];
  const nx = Math.ceil(((origin[0] + size[0]) * voxel) / CELL - 1e-6) - x0;
  const nz = Math.ceil(((origin[2] + size[2]) * voxel) / CELL - 1e-6) - z0;
  const tops = new Float32Array(nx * nz);
  for (let z = 0; z < size[2]; z++) {
    for (let x = 0; x < size[0]; x++) {
      const top = blockedUpTo(grid, voxel, x, z);
      if (top === 0) continue;
      // Un cube plus grand que la case en couvre plusieurs.
      const [i0, i1] = [Math.floor(((origin[0] + x) * voxel) / CELL + 1e-6) - x0, Math.ceil(((origin[0] + x + 1) * voxel) / CELL - 1e-6) - x0];
      const [j0, j1] = [Math.floor(((origin[2] + z) * voxel) / CELL + 1e-6) - z0, Math.ceil(((origin[2] + z + 1) * voxel) / CELL - 1e-6) - z0];
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) tops[i + j * nx] = Math.max(tops[i + j * nx], top);
    }
  }
  const heights: Heights = { tops: tops.slice(), nx, nz, x0, z0 };
  const kind = (i: number, j: number) => {
    const top = tops[i + j * nx];
    return top > TALL ? Infinity : top;
  };
  const footings: Footing[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const wanted = kind(i, j);
      if (wanted === 0) continue;
      let w = 1;
      while (i + w < nx && kind(i + w, j) === wanted) w++;
      let d = 1;
      grow: while (j + d < nz) {
        for (let k = 0; k < w; k++) if (kind(i + k, j + d) !== wanted) break grow;
        d++;
      }
      let top = 0;
      for (let dj = 0; dj < d; dj++) {
        for (let di = 0; di < w; di++) {
          top = Math.max(top, tops[i + di + (j + dj) * nx]);
          tops[i + di + (j + dj) * nx] = 0;
        }
      }
      footings.push({ x: (x0 + i + w / 2) * CELL, z: (z0 + j + d / 2) * CELL, w: w * CELL, d: d * CELL, top });
    }
  }
  return simplify(footings, precision).flatMap((box) => tiers(box, heights));
}

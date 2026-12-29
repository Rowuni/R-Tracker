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
  const way = blocks < Infinity ? approach(footings) : [];
  for (;;) {
    // Une tour ronde se découpe en dizaines de marches : au-delà du compte, on réunit quand même les plus proches, sans changer une marche en mur.
    const walls = boxes.filter(stops).length;
    const crowded = { walls: walls > blocks, ledges: boxes.length - walls > LEDGES };
    let best: { i: number; j: number; box: Footing; spare: number } | null = null;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        const wall = stops(a);
        const forced = wall === stops(b) && (wall ? crowded.walls : blocks < Infinity && crowded.ledges);
        if (!forced && !alike(a, b)) continue;
        const { box, spare } = union(a, b);
        if ((!forced && spare > Math.max(spareAllowed, box.w * box.d * share)) || (best && spare >= best.spare)) continue;
        if (stops(box) && way.some(([x, z]) => covers(box, x, z))) continue;
        best = { i, j, box, spare };
      }
    }
    if (!best) return boxes;
    boxes.splice(best.j, 1);
    boxes[best.i] = best.box;
  }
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
  return simplify(footings, precision);
}

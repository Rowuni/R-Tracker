import { Matrix4, Vector3 } from 'three';
import { finish, type Job } from './job';
import { COVERED, LAYER_CODES, MeshData, linear, matrixOf, type Layer } from './mesh-data';
import type { Model, Prim } from './model';

/** Point local, de -0,5 à 0,5 sur chaque axe. Trop fin, un objet n'a pas d'arrondi : il disparaîtrait. */
function inside({ kind, size, taper = 1 }: Prim, voxel: number, x: number, y: number, z: number): boolean {
  const E = 0.5 + 1e-6;
  if (Math.abs(x) > E || Math.abs(y) > E || Math.abs(z) > E) return false;
  if (kind !== 'prism') {
    const thin = voxel * 1.6;
    // Une ficelle entre deux rangées n'en remplit qu'une.
    if (kind === 'cyl' && size[0] < voxel * 0.6 && (x > 0.49 || z > 0.49)) return false;
    if (size[0] < thin) x = 0;
    if (size[1] < thin && kind !== 'cyl') y = 0;
    if (size[2] < thin) z = 0;
  }
  switch (kind) {
    case 'box': return true;
    case 'ball': return x * x + y * y + z * z <= 0.25;
    case 'round': return x ** 4 + y ** 4 + z ** 4 <= 0.0625;
    case 'cyl': {
      const radius = Math.max(0.5 * (1 + (taper - 1) * (y + 0.5)), (0.72 * voxel) / Math.max(size[0], size[2]));
      return x * x + z * z <= radius * radius;
    }
    case 'prism': return Math.abs(z) <= 0.5 * (0.5 - y) + 1e-6;
  }
}

export interface Grid {
  /** Indice dans `palette`, plus un ; 0 : vide. */
  cells: Uint16Array;
  size: readonly [number, number, number];
  origin: readonly [number, number, number];
  palette: { color: number; layer: Layer }[];
}

/** Découpe le modèle en cubes ; une forme peinte après une autre la remplace. */
export function voxelize(model: Model, voxel: number): Grid {
  const corner = new Vector3();
  const shapes = model.map((prim) => {
    // Un détail plus fin qu'un cube disparaîtrait entre deux centres.
    const matrix = matrixOf(prim, voxel * 1.001);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(matrix);
      corner.toArray().forEach((v, axis) => {
        min[axis] = Math.min(min[axis], v);
        max[axis] = Math.max(max[axis], v);
      });
    }
    // Un pavé droit, même tourné d'un quart de tour : ses cubes se comptent sans les essayer un par un.
    const straight = prim.kind === 'box' && [0, 1, 2].every((row) => [0, 1, 2].filter((column) => Math.abs(matrix.elements[row + column * 4]) > 1e-7).length === 1);
    return { prim, straight, inverse: new Matrix4().copy(matrix).invert(), low: min, high: max, min: min.map((v) => Math.floor(v / voxel + 1e-4)), max: max.map((v) => Math.ceil(v / voxel - 1e-4)) };
  });
  const origin = [0, 1, 2].map((a) => Math.min(...shapes.map((s) => s.min[a]))) as [number, number, number];
  const size = [0, 1, 2].map((a) => Math.max(...shapes.map((s) => s.max[a])) - origin[a]) as [number, number, number];
  const cells = new Uint16Array(size[0] * size[1] * size[2]);
  const palette: Grid['palette'] = [];
  const indices = new Map<string, number>();
  const p = new Vector3();
  for (const { prim, straight, inverse, low, high, min, max } of shapes) {
    const layer: Layer = prim.glow ?? 'solid';
    const key = `${prim.color}:${layer}`;
    let index = prim.cut ? 0 : indices.get(key);
    if (index === undefined) {
      index = palette.push({ color: prim.color, layer });
      indices.set(key, index);
    }
    if (straight) {
      // Un cube compte si son centre est dans le pavé.
      const [x0, y0, z0] = low.map((v, axis) => Math.max(min[axis], Math.ceil((v - (high[axis] - v) * 1e-6) / voxel - 0.5)));
      const [x1, y1, z1] = high.map((v, axis) => Math.min(max[axis], Math.floor((v + (v - low[axis]) * 1e-6) / voxel - 0.5) + 1));
      for (let y = y0; y < y1; y++) {
        for (let z = z0; z < z1; z++) {
          const row = size[0] * (z - origin[2] + size[2] * (y - origin[1])) - origin[0];
          if (x1 > x0) cells.fill(index, row + x0, row + x1);
        }
      }
      continue;
    }
    for (let y = min[1]; y < max[1]; y++) {
      for (let z = min[2]; z < max[2]; z++) {
        for (let x = min[0]; x < max[0]; x++) {
          p.set((x + 0.5) * voxel, (y + 0.5) * voxel, (z + 0.5) * voxel).applyMatrix4(inverse);
          if (inside(prim, voxel, p.x, p.y, p.z)) cells[x - origin[0] + size[0] * (z - origin[2] + size[2] * (y - origin[1]))] = index;
        }
      }
    }
  }
  return { cells, size, origin, palette };
}

const SHADES = [0.56, 0.72, 0.87, 1];
/** Lumière dans un coin, de 0 à 3 : ses deux voisines et celle du fond la lui prennent. */
const lightAt = (a: number, b: number, corner: number): number => (a + b === 2 ? 0 : 3 - a - b - (corner === 0 ? 0 : 1));

/** Les faces d'un côté qui donnent sur du vide, rangées par tranche. */
interface Side {
  /** Case de chaque face, dans la grille bordée. */
  cells: Uint32Array;
  /** Sa place dans la tranche. */
  spots: Uint32Array;
  /** Où commence chaque tranche. */
  starts: Uint32Array;
}

/** Le modèle entouré d'une case vide : lire une voisine ne demande plus de vérifier que l'on reste dans la grille. */
interface Bordered {
  grid: Uint16Array;
  size: Grid['size'];
  /** Pas dans la grille le long de x, y et z. */
  strides: readonly [number, number, number];
}

function border({ cells, size }: Grid): Bordered {
  const [w, h, d] = [size[0] + 2, size[1] + 2, size[2] + 2];
  const grid = new Uint16Array(w * h * d);
  for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) grid.set(cells.subarray(size[0] * (z + size[2] * y), size[0] * (z + 1 + size[2] * y)), 1 + w * (z + 1 + d * (y + 1)));
  return { grid, size, strides: [1, w * d, w] };
}

/** Faces d'un côté, dans l'ordre où on les trouve. */
class Found {
  cells = new Uint32Array(256);
  spots = new Uint32Array(256);
  slices = new Uint16Array(256);
  length = 0;

  add(cell: number, slice: number, spot: number): void {
    if (this.length === this.cells.length) this.grow();
    this.cells[this.length] = cell;
    this.spots[this.length] = spot;
    this.slices[this.length++] = slice;
  }

  private grow(): void {
    const { cells, spots, slices } = this;
    this.cells = new Uint32Array(this.length * 2);
    this.spots = new Uint32Array(this.length * 2);
    this.slices = new Uint16Array(this.length * 2);
    this.cells.set(cells);
    this.spots.set(spots);
    this.slices.set(slices);
  }

  /** Range les faces par tranche. */
  sorted(slices: number): Side {
    const starts = new Uint32Array(slices + 1);
    for (let i = 0; i < this.length; i++) starts[this.slices[i] + 1]++;
    for (let i = 1; i <= slices; i++) starts[i] += starts[i - 1];
    const next = starts.slice();
    const side: Side = { cells: new Uint32Array(this.length), spots: new Uint32Array(this.length), starts };
    for (let i = 0; i < this.length; i++) {
      const to = next[this.slices[i]]++;
      side.cells[to] = this.cells[i];
      side.spots[to] = this.spots[i];
    }
    return side;
  }
}

/** Les faces visibles d'un modèle : de quoi le dessiner, de près comme de loin. */
export interface Shell {
  bordered: Bordered;
  /** Deux côtés par axe : vers l'avant, puis vers l'arrière. */
  sides: readonly Side[];
  origin: Grid['origin'];
  palette: Grid['palette'];
}

/** La grille ne se lit qu'une fois, dans l'ordre de la mémoire : c'est l'étape la plus longue d'un chargement. */
export function shellOf(cubes: Grid): Shell {
  const bordered = border(cubes);
  const { grid, size: [sx, sy, sz], strides: [, up, row] } = bordered;
  const found = [0, 1, 2, 3, 4, 5].map(() => new Found());
  const [east, west, top, bottom, south, north] = found;
  for (let y = 0; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      let at = 1 + row * (z + 1) + up * (y + 1);
      for (let x = 0; x < sx; x++, at++) {
        if (grid[at] === 0) continue;
        if (grid[at + 1] === 0) east.add(at, x, y + z * sy);
        if (grid[at - 1] === 0) west.add(at, x, y + z * sy);
        if (grid[at + up] === 0) top.add(at, y, z + x * sz);
        if (grid[at - up] === 0) bottom.add(at, y, z + x * sz);
        if (grid[at + row] === 0) south.add(at, z, x + y * sx);
        if (grid[at - row] === 0) north.add(at, z, x + y * sx);
      }
    }
  }
  return { bordered, sides: found.map((side, i) => side.sorted(cubes.size[i >> 1])), origin: cubes.origin, palette: cubes.palette };
}

/** Tout est à la même lumière. */
const EVEN = 255;
/** Lumière aux quatre coins d'une face, deux bits chacun ; `f` : la case devant elle. */
function cornersLight(grid: Uint16Array, f: number, su: number, sv: number): number {
  const left = grid[f - su] === 0 ? 0 : 1;
  const right = grid[f + su] === 0 ? 0 : 1;
  const low = grid[f - sv] === 0 ? 0 : 1;
  const high = grid[f + sv] === 0 ? 0 : 1;
  return lightAt(left, low, grid[f - su - sv]) | (lightAt(right, low, grid[f + su - sv]) << 2) | (lightAt(right, high, grid[f + su + sv]) << 4) | (lightAt(left, high, grid[f - su + sv]) << 6);
}

/** Vrai si les quatre coins ont la même lumière : la face peut s'agrandir. */
const isFlat = (light: number): boolean => light === (light & 3) * 0b01010101;

/** Vrai s'il y a quelque chose plus haut dans la même colonne. */
function roofed(grid: Uint16Array, from: number, up: number): boolean {
  for (let at = from; at < grid.length; at += up) if (grid[at] !== 0) return true;
  return false;
}
/** Marque d'une face à l'abri, au-dessus de la couleur et de la lumière. */
const SHELTERED = 1 << 24;

export interface MeshOptions {
  /** Faux : sans ombre dans les creux, ce que personne ne voit de loin. */
  shaded?: boolean;
  /** Distingue les dessus à l'abri de ceux à ciel ouvert, pour la neige. */
  weathered?: boolean;
}

/** Ce que partagent les six côtés d'un modèle. */
interface Sheet {
  data: MeshData;
  bordered: Bordered;
  origin: Grid['origin'];
  colors: readonly { rgb: readonly [number, number, number]; code: number }[];
  voxel: number;
}

/** Pose les rectangles d'un côté du modèle. */
class SideMesher {
  private readonly sheet: Sheet;
  private readonly axis: number;
  private readonly direction: 1 | -1;
  /** Les deux axes de la tranche, et sa taille. */
  private readonly u: number;
  private readonly v: number;
  private readonly nu: number;
  private readonly nv: number;
  private readonly mask: Int32Array;
  private readonly point = [0, 0, 0];
  private readonly normal = [0, 0, 0];
  private readonly corners = new Uint32Array(4);

  constructor(sheet: Sheet, axis: number, direction: 1 | -1) {
    this.sheet = sheet;
    this.axis = axis;
    this.direction = direction;
    this.u = (axis + 1) % 3;
    this.v = (axis + 2) % 3;
    this.nu = sheet.bordered.size[this.u];
    this.nv = sheet.bordered.size[this.v];
    this.mask = new Int32Array(this.nu * this.nv);
    this.normal[axis] = direction;
  }

  run({ cells, spots, starts }: Side, { shaded = true, weathered = false }: MeshOptions): void {
    const { grid, strides } = this.sheet.bordered;
    const [ahead, su, sv] = [this.direction * strides[this.axis], strides[this.u], strides[this.v]];
    const open = weathered && this.axis === 1 && this.direction === 1;
    for (let slice = 0; slice + 1 < starts.length; slice++) {
      const [from, to] = [starts[slice], starts[slice + 1]];
      if (from === to) continue;
      let [first, last] = [this.nv, 0];
      for (let i = from; i < to; i++) {
        const [at, spot] = [cells[i], spots[i]];
        this.mask[spot] = (grid[at] << 8) | (shaded ? cornersLight(grid, at + ahead, su, sv) : EVEN) | (open && roofed(grid, at + ahead, ahead) ? SHELTERED : 0);
        const j = Math.floor(spot / this.nu);
        if (j < first) first = j;
        if (j > last) last = j;
      }
      this.sweep(slice, first, last);
    }
  }

  /** Regroupe les faces d'une tranche en rectangles, et vide le masque au passage. */
  private sweep(slice: number, first: number, last: number): void {
    const { mask, nu } = this;
    for (let j = first; j <= last; j++) {
      for (let i = 0; i < nu;) {
        const value = mask[i + j * nu];
        if (value === 0) {
          i++;
          continue;
        }
        let width = 1;
        let height = 1;
        if (isFlat(value & 255)) {
          while (i + width < nu && mask[i + width + j * nu] === value) width++;
          while (j + height <= last && this.same(value, i, j + height, width)) height++;
        }
        for (let dj = 0; dj < height; dj++) mask.fill(0, i + (j + dj) * nu, i + width + (j + dj) * nu);
        this.quad(value, slice, i, j, width, height);
        i += width;
      }
    }
  }

  private same(value: number, i: number, j: number, width: number): boolean {
    for (let at = i + j * this.nu, end = at + width; at < end; at++) if (this.mask[at] !== value) return false;
    return true;
  }

  private quad(value: number, slice: number, i: number, j: number, width: number, height: number): void {
    const { sheet: { data, origin, colors, voxel }, point, normal, corners, axis, u, v, direction } = this;
    const light = value & 255;
    const { rgb: [r, g, b], code } = colors[((value >> 8) & 0xffff) - 1];
    const layer = code === 1 && value & SHELTERED ? COVERED : code;
    point[axis] = (slice + (direction > 0 ? 1 : 0) + origin[axis]) * voxel;
    for (let k = 0; k < 4; k++) {
      point[u] = (i + (k === 1 || k === 2 ? width : 0) + origin[u]) * voxel;
      point[v] = (j + (k > 1 ? height : 0) + origin[v]) * voxel;
      const shade = code === 1 ? SHADES[(light >> (k * 2)) & 3] : 1;
      corners[k] = data.vertex(point[0], point[1], point[2], normal[0], normal[1], normal[2], r * shade, g * shade, b * shade, layer);
    }
    // Coupe le carré dans le sens qui garde un ombrage régulier.
    const split = (light & 3) + ((light >> 4) & 3) >= ((light >> 2) & 3) + ((light >> 6) & 3) ? 0 : 1;
    const [p, q, s, t] = [corners[split], corners[split + 1], corners[split + 2 & 3], corners[split + 3 & 3]];
    if (direction > 0) {
      data.triangle(p, q, s);
      data.triangle(p, s, t);
    } else {
      data.triangle(t, s, p);
      data.triangle(s, q, p);
    }
  }
}

/** Regroupe les faces en grands rectangles, là où la couleur et l'ombrage sont les mêmes. */
export const meshVoxels = (shell: Shell, voxel: number, options?: MeshOptions): MeshData => finish(meshJob(shell, voxel, options));

/** La même chose par étapes, une par côté : un immeuble entier d'un coup ferait sauter une image. */
export function* meshJob({ bordered, sides, origin, palette }: Shell, voxel: number, options: MeshOptions = {}): Job<MeshData> {
  const sheet: Sheet = { data: new MeshData(), bordered, origin, voxel, colors: palette.map(({ color, layer }) => ({ rgb: linear(color), code: LAYER_CODES[layer] })) };
  for (const [i, side] of sides.entries()) {
    new SideMesher(sheet, i >> 1, i % 2 === 0 ? 1 : -1).run(side, options);
    yield;
  }
  return sheet.data;
}

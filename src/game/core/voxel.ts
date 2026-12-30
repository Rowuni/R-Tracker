import { Matrix4, Vector3 } from 'three';
import { finish, type Job } from './job';
import type { Model, Prim } from './model';
import { LAYER_CODES, MeshData, linear, matrixOf, type Layer } from './mesh-data';

/**
 * Point local, chaque axe allant de -0,5 à 0,5. Un poteau ou un œil d'un ou deux cubes n'a pas d'arrondi :
 * il disparaîtrait, le centre de ses cubes étant dans les angles.
 */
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

/** Faces visibles, regroupées en grands rectangles là où la couleur et l'ombrage sont les mêmes. */
export const buildVoxels = (model: Model, voxel: number): MeshData => (model.length === 0 ? new MeshData() : meshVoxels(voxelize(model, voxel), voxel));

/** `shaded` faux : sans ombre dans les creux. Les faces se rejoignent alors bien mieux, et de loin personne ne le voit. */
export const meshVoxels = (grid: Grid, voxel: number, shaded = true): MeshData => finish(meshJob(grid, voxel, shaded));

/** La même chose en six étapes, une par côté : un immeuble entier d'un coup ferait sauter une image. */
export function* meshJob({ cells, size, origin, palette }: Grid, voxel: number, shaded = true): Job<MeshData> {
  const data = new MeshData();
  // Une case vide tout autour : lire une voisine ne demande plus de vérifier que l'on reste dans la grille.
  const [w, h, d] = [size[0] + 2, size[1] + 2, size[2] + 2];
  const grid = new Uint16Array(w * h * d);
  for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) grid.set(cells.subarray(size[0] * (z + size[2] * y), size[0] * (z + 1 + size[2] * y)), 1 + w * (z + 1 + d * (y + 1)));
  /** Pas dans la grille le long de x, y et z. */
  const strides = [1, w * d, w];
  const colors = palette.map(({ color, layer }) => ({ rgb: linear(color), code: LAYER_CODES[layer] }));
  const point = [0, 0, 0];
  const n = [0, 0, 0];
  const corners = new Uint32Array(4);

  /** Toutes les faces tournées d'un côté. */
  const pass = (axis: number, direction: number): void => {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const [step, su, sv] = [strides[axis], strides[u], strides[v]];
    const [nu, nv] = [size[u], size[v]];
    const mask = new Int32Array(nu * nv);
    const ahead = direction * step;
    for (let slice = 0; slice < size[axis]; slice++) {
      let any = false;
      for (let j = 0; j < nv; j++) {
        // Boucle la plus lue de la ville, des centaines de milliers de tours par bâtiment : rien n'y est alloué.
        let at = (slice + 1) * step + (j + 1) * sv + su;
        for (let i = 0; i < nu; i++, at += su) {
          const color = grid[at];
          const f = at + ahead;
          if (color === 0 || grid[f] !== 0) continue;
          any = true;
          if (!shaded) {
            mask[i + j * nu] = (color << 8) | 255;
            continue;
          }
          const left = grid[f - su] === 0 ? 0 : 1;
          const right = grid[f + su] === 0 ? 0 : 1;
          const low = grid[f - sv] === 0 ? 0 : 1;
          const high = grid[f + sv] === 0 ? 0 : 1;
          mask[i + j * nu] = (color << 8) | lightAt(left, low, grid[f - su - sv]) | (lightAt(right, low, grid[f + su - sv]) << 2) | (lightAt(right, high, grid[f + su + sv]) << 4) | (lightAt(left, high, grid[f - su + sv]) << 6);
        }
      }
      if (!any) continue;
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu;) {
          const value = mask[i + j * nu];
          if (value === 0) {
            i++;
            continue;
          }
          const ao = value & 255;
          const a0 = ao & 3;
          const a1 = (ao >> 2) & 3;
          const a2 = (ao >> 4) & 3;
          const a3 = (ao >> 6) & 3;
          let width = 1;
          let height = 1;
          if (a0 === a1 && a1 === a2 && a2 === a3) {
            while (i + width < nu && mask[i + width + j * nu] === value) width++;
            grow: while (j + height < nv) {
              for (let k = 0; k < width; k++) if (mask[i + k + (j + height) * nu] !== value) break grow;
              height++;
            }
          }
          for (let dj = 0; dj < height; dj++) mask.fill(0, i + (j + dj) * nu, i + width + (j + dj) * nu);

          const { rgb: [r, g, b], code } = colors[(value >> 8) - 1];
          point[axis] = (slice + (direction > 0 ? 1 : 0) + origin[axis]) * voxel;
          n[axis] = direction;
          n[u] = n[v] = 0;
          for (let k = 0; k < 4; k++) {
            point[u] = (i + (k === 1 || k === 2 ? width : 0) + origin[u]) * voxel;
            point[v] = (j + (k > 1 ? height : 0) + origin[v]) * voxel;
            const shade = code === 1 ? SHADES[(ao >> (k * 2)) & 3] : 1;
            corners[k] = data.vertex(point[0], point[1], point[2], n[0], n[1], n[2], r * shade, g * shade, b * shade, code);
          }
          // Coupe le carré dans le sens qui garde un ombrage régulier.
          const split = a0 + a2 >= a1 + a3 ? 0 : 1;
          const [p, q, s, t] = [corners[split], corners[split + 1], corners[split + 2 & 3], corners[split + 3 & 3]];
          if (direction > 0) {
            data.triangle(p, q, s);
            data.triangle(p, s, t);
          } else {
            data.triangle(t, s, p);
            data.triangle(s, q, p);
          }
          i += width;
        }
      }
    }
  };
  for (let axis = 0; axis < 3; axis++) {
    for (const direction of [1, -1]) {
      pass(axis, direction);
      yield;
    }
  }
  return data;
}

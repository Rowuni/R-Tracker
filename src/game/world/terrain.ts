import type { BufferGeometry } from 'three';
import { hash, mix } from '../core/model';
import { MeshData, linear } from '../core/mesh-data';
import { toGeometry } from '../core/kit';
import type { Job } from '../core/job';
import { MARGIN, POND, SHORE_LINE, SOUTH_EDGE, WATER_LEVEL, smooth, type Layout, type Plan, type Point, type Rect } from './layout';
import { depths, type Block } from './plan';

const CORNER = 34;
const FAR_MARGIN = 50;
/** Montagnes, au nord des deux villes. */
const HIGHLANDS = 118;

export interface Island {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

const islandBetween = (west: number, east: number, north: number, south: number): Island => ({ cx: (west + east) / 2, cz: (north + south) / 2, hx: (east - west) / 2, hz: (south - north) / 2 });

/** La ville, puis l'île d'en face, et l'île d'essai s'il y en a une. */
export function islandsOf({ town, far, lab }: Layout): readonly [Island, Island, ...Island[]] {
  return [
    islandBetween(town.west - MARGIN, town.east + MARGIN, town.north - HIGHLANDS, SOUTH_EDGE),
    islandBetween(far.town.west - FAR_MARGIN, far.town.east + 26, far.town.north - HIGHLANDS, far.town.south + 60),
    ...(lab ? [{ cx: lab.ground.x, cz: lab.ground.z, hx: lab.ground.w / 2 + 26, hz: lab.ground.d / 2 + 26 }] : []),
  ];
}

/** Rectangle qui contient tout ce qui dépasse de l'eau. */
export function boundsOf(islands: readonly Island[]): Island {
  return islandBetween(
    Math.min(...islands.map((i) => i.cx - i.hx)), Math.max(...islands.map((i) => i.cx + i.hx)),
    Math.min(...islands.map((i) => i.cz - i.hz)), Math.max(...islands.map((i) => i.cz + i.hz)),
  );
}

function noise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = smooth(0, 1, x - xi);
  const v = smooth(0, 1, z - zi);
  const a = hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u;
  const b = hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u;
  return a * (1 - v) + b * v;
}

/** Lac au milieu d'un grand pâté de maisons. */
export interface Basin extends Point {
  /** Distance de son milieu à la rive, à peu près. */
  reach: number;
  /** Assez grand pour un îlot. */
  island: boolean;
}

export interface Terrain {
  islands: readonly Island[];
  /** Emprise des deux îles et du bras de mer. */
  bounds: Island;
  /** Limite ouest de la ville : au-delà, le rivage est sauvage. */
  west: number;
  /** Au-delà, à l'est, le sud n'est plus une plage. */
  east: number;
  /** Distance au rivage : négative à terre. */
  shore(x: number, z: number): number;
  /** Sol, par marches : fines en ville, d'un demi-mètre dans la nature. */
  height(x: number, z: number): number;
  /** Pente des buttes, sans marches : ce que suivent les rues. */
  relief(x: number, z: number): number;
  /** Mètres à l'intérieur du rivage d'un lac ; négatif au-dehors, -Infinity s'il n'y en a pas. */
  lake(x: number, z: number): number;
  /** Le lac de ce pâté de maisons, s'il est assez grand pour en avoir un. */
  basin(block: Block): Basin | null;
  /** Distance à ce qui est construit, 0 dedans. */
  outskirts(x: number, z: number): number;
}

/** Distance au bord d'un rectangle aux coins ronds, négative à l'intérieur. */
function edge({ cx, cz, hx, hz }: Island, x: number, z: number): number {
  const qx = Math.abs(x - cx) - hx + CORNER;
  const qz = Math.abs(z - cz) - hz + CORNER;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - CORNER;
}

/** Marches de l'herbe, en ville puis dans la campagne. */
const [FINE, COARSE] = [0.125, 0.5];

/** Largeur d'un terrain et de sa cour, depuis le milieu de la rue. */
const YARD = 23;
/** Côté d'une case où l'on retient la distance aux rues. */
const COARSE_CELL = 8;

/** Un lac commence derrière les jardins, à cette distance des rues ; il lui faut au moins cette largeur, et bien plus pour un îlot. */
const [BANK, POOL, VAST] = [25.5, 8, 21];

/** Une butte est plate au sommet : ses quatre versants se multiplient, ce qui l'abaisse un peu. */
const HUMP = 1.12;

export function createTerrain(layout: Layout): Terrain {
  const islands = islandsOf(layout);
  const [main, distant, extra] = islands;
  const { town, far, lab } = layout;
  const shore = (x: number, z: number): number => {
    const rough = (noise(x / 17, z / 17) - 0.5) * 13;
    if (extra && x > extra.cx - extra.hx - 60) return edge(extra, x, z) + rough;
    // Côte droite devant la ville, plus sauvage ailleurs.
    const wild = z > 30 ? smooth(town.east + 4, town.east + 26, Math.abs(x)) : 1;
    return Math.min(edge(main, x, z) + rough * wild, edge(distant, x, z) + rough);
  };
  const planAt = (x: number): Plan => (x < layout.bridge.x ? far : layout.near);
  // Une ville plate ; ici et là, une butte au milieu d'un pâté de maisons. Les avenues qui l'entourent restent à plat.
  const relief = (x: number, z: number): number => {
    const block = planAt(x).blockAt(x, z);
    return block && block.hill > 0 ? depths(block, x, z).reduce((rise, d) => rise * smooth(9, 50, d), block.hill * HUMP) : 0;
  };
  const flat: readonly Rect[] = [{ x: 0, z: 10, w: 206, d: 2 * (SHORE_LINE - 10) }, ...layout.causeways.map((r) => ({ ...r, d: r.d + 10 })), layout.camp, ...(lab ? [lab.ground] : [])];
  const known = new Map<number, number>();
  const toStreet = (i: number, j: number): number => {
    const key = (i + 32_768) * 65_536 + j + 32_768;
    let distance = known.get(key);
    if (distance === undefined) {
      distance = planAt(i * COARSE_CELL).nearest({ x: i * COARSE_CELL, z: j * COARSE_CELL }, 160)?.away ?? 160;
      known.set(key, distance);
    }
    return distance;
  };
  /** Distance à la rue la plus proche, lissée entre les cases. */
  const fromStreet = (x: number, z: number): number => {
    const [i, j] = [Math.floor(x / COARSE_CELL), Math.floor(z / COARSE_CELL)];
    const [u, v] = [x / COARSE_CELL - i, z / COARSE_CELL - j];
    return (toStreet(i, j) * (1 - u) + toStreet(i + 1, j) * u) * (1 - v) + (toStreet(i, j + 1) * (1 - u) + toStreet(i + 1, j + 1) * u) * v;
  };
  const basins = new Map<Block, Basin | null>();
  const basin = (block: Block): Basin | null => {
    let found = basins.get(block);
    if (found !== undefined) return found;
    found = null;
    if (block.hill === 0) {
      const [xs, zs] = [block.corners.map((c) => c.x), block.corners.map((c) => c.z)];
      let deepest = { x: 0, z: 0, away: 0 };
      for (let i = Math.ceil(Math.min(...xs) / COARSE_CELL); i * COARSE_CELL < Math.max(...xs); i++) {
        for (let j = Math.ceil(Math.min(...zs) / COARSE_CELL); j * COARSE_CELL < Math.max(...zs); j++) {
          const p = { x: i * COARSE_CELL, z: j * COARSE_CELL };
          if (planAt(p.x).blockAt(p.x, p.z) === block && toStreet(i, j) > deepest.away) deepest = { ...p, away: toStreet(i, j) };
        }
      }
      const reach = deepest.away - BANK;
      if (reach >= POOL) found = { x: deepest.x, z: deepest.z, reach, island: reach >= VAST };
    }
    basins.set(block, found);
    return found;
  };
  const lake = (x: number, z: number): number => {
    const block = planAt(x).blockAt(x, z);
    // La rive ondule un peu : une cour carrée ne fait pas un lac carré.
    return block && basin(block) ? fromStreet(x, z) - BANK + (noise(x / 11 + 3, z / 11 + 8) - 0.5) * 4 : -Infinity;
  };
  const outskirts = (x: number, z: number): number => {
    // Au milieu d'un pâté de maisons, on est toujours en ville.
    if (planAt(x).blockAt(x, z)) return 0;
    let nearest = Infinity;
    for (const r of flat) nearest = Math.min(nearest, Math.hypot(Math.max(Math.abs(x - r.x) - r.w / 2, 0), Math.max(Math.abs(z - r.z) - r.d / 2, 0)));
    return Math.min(nearest, Math.max(0, fromStreet(x, z) - YARD));
  };
  /** Hauteur, et marche à laquelle l'arrondir. */
  const raw = (x: number, z: number): [number, number] => {
    const d = shore(x, z);
    const pond = Math.hypot(x - POND.x, (z - POND.z) * 1.15);
    if (pond < POND.r + 3) return [-1.9 * smooth(POND.r + 2.5, POND.r - 2.5, pond), COARSE];
    if (d > -13) return [-3.6 + 3.6 * smooth(9, -13, d), COARSE];
    const inside = lake(x, z);
    if (inside > -2) {
      const { x: cx, z: cz, island } = basin(planAt(x).blockAt(x, z)!)!;
      return [-2.8 * smooth(-2, 7, inside) + (island ? 3.4 * smooth(7, 3.2, Math.hypot(x - cx, z - cz)) : 0), COARSE];
    }
    const out = outskirts(x, z);
    const base = relief(x, z);
    if (out < 5) return [base, FINE];
    const inland = smooth(5, 22, out) * smooth(-13, -27, d);
    // Loin des maisons, au nord, de vraies montagnes.
    const { north } = x < layout.bridge.x ? far.town : town;
    const peaks = smooth(18, 72, out) * smooth(-13, -52, d) * smooth(north + 70, north - 30, z);
    return [base + inland * (1 + 5 * noise(x / 21 + 7, z / 21 + 3) ** 1.4) + peaks * (9 + 27 * noise(x / 46 + 2, z / 46 + 5) ** 1.2), COARSE];
  };
  const bounds = boundsOf(islands);
  // Lu des centaines de milliers de fois, un mètre carré à la fois : chaque case n'est calculée qu'une fois.
  const [west, north] = [Math.floor(bounds.cx - bounds.hx) - 30, Math.floor(bounds.cz - bounds.hz) - 30];
  const [nx, nz] = [Math.ceil(bounds.hx * 2) + 60, Math.ceil(bounds.hz * 2) + 60];
  const heights = new Float32Array(nx * nz).fill(NaN);
  const height = (x: number, z: number): number => {
    const [i, j] = [Math.floor(x), Math.floor(z)];
    const at = i - west + (j - north) * nx;
    const inside = i >= west && i < west + nx && j >= north && j < north + nz;
    if (inside && !Number.isNaN(heights[at])) return heights[at];
    const [exact, step] = raw(i + 0.5, j + 0.5);
    // En ville, l'herbe reste toujours un peu sous le trottoir qui la borde.
    const h = (step === FINE ? Math.floor(exact / step + 1e-6) : Math.round(exact / step)) * step;
    if (inside) heights[at] = h;
    return h;
  };
  return { islands, bounds, west: town.west, east: town.east + MARGIN + 40, shore, lake, basin, outskirts, height, relief };
}

const GRASS = [0x86bf5a, 0x7ab552, 0x93c965];
const SAND = 0xf0dca6;
const ROCK = 0xa3a29a;
const SNOW = 0xf2f6fa;

/** Teinte par grandes taches ; la matière nuance ensuite chaque cube. */
function groundColor(terrain: Terrain, x: number, z: number, h: number): number {
  if (h < WATER_LEVEL - 0.3) return mix(0xcdbb86, 0x5f9aa0, smooth(-1.2, -3.6, h));
  if (terrain.shore(x, z) > -9.5 || (z > SHORE_LINE && x > terrain.west && x < terrain.east) || (h < -0.25 && Math.hypot(x - POND.x, z - POND.z) > POND.r + 4)) return mix(SAND, 0xe4cb8d, 0.3);
  if (h > 25 + noise(x / 7, z / 7) * 4) return SNOW;
  if (h > 13 + noise(x / 11, z / 11) * 5) return mix(ROCK, 0x8d9b7c, 0.35);
  return mix(GRASS[Math.floor(noise(x / 9, z / 9) * 2.99)], 0xa7d470, 0.12);
}

/** Sous cette hauteur, l'eau cache tout. */
const SUNK = WATER_LEVEL - 0.6;

/** Terrasses de cubes d'un mètre, sur un carré de ville ; `covered` : cases entièrement sous un trottoir ou une rue. */
export function* groundGeometry(terrain: Terrain, x0: number, z0: number, size: number, covered: Uint8Array): Job<BufferGeometry> {
  const side = size + 2;
  const heights = new Float32Array(side * side);
  const at = (i: number, j: number): number => heights[i + 1 + (j + 1) * side];
  for (let j = -1; j <= size; j++) {
    if (j % 16 === 0) yield;
    for (let i = -1; i <= size; i++) heights[i + 1 + (j + 1) * side] = terrain.height(x0 + i + 0.5, z0 + j + 0.5);
  }
  yield;
  const data = new MeshData();
  const quad = (points: readonly (readonly [number, number, number])[], n: readonly [number, number, number], color: number, shade = 1) => {
    const [r, g, b] = linear(color);
    const [p, q, s, t] = points.map((point) => data.vertex(...point, ...n, r * shade, g * shade, b * shade));
    data.triangle(p, q, s);
    data.triangle(p, s, t);
  };
  const tints = new Uint32Array(size);
  for (let j = 0; j < size; j++) {
    if (j % 8 === 0) yield;
    const z = z0 + j;
    for (let i = 0; i < size; i++) tints[i] = at(i, j) < SUNK ? 0 : groundColor(terrain, x0 + i + 0.5, z + 0.5, at(i, j));
    const hidden = (i: number) => at(i, j) < SUNK || covered[i + j * size] === 1;
    for (let i = 0; i < size;) {
      if (hidden(i)) {
        i++;
        continue;
      }
      const y = at(i, j);
      let end = i + 1;
      while (end < size && !hidden(end) && at(end, j) === y && tints[end] === tints[i]) end++;
      quad([[x0 + i, y, z], [x0 + i, y, z + 1], [x0 + end, y, z + 1], [x0 + end, y, z]], [0, 1, 0], tints[i]);
      i = end;
    }
    for (let i = 0; i < size; i++) {
      const y = at(i, j);
      if (y < SUNK) continue;
      const x = x0 + i;
      // Une marche basse reste de l'herbe ; un talus montre sa terre.
      const earth = (drop: number) => (y > -0.5 && y <= 13 && drop > FINE * 2 ? mix(tints[i], 0x9a6f47, 0.6) : tints[i]);
      const [e, w, s, n] = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)].map((h) => Math.max(h, SUNK - 0.5));
      if (e < y) quad([[x + 1, e, z + 1], [x + 1, e, z], [x + 1, y, z], [x + 1, y, z + 1]], [1, 0, 0], earth(y - e), 0.92);
      if (w < y) quad([[x, w, z], [x, w, z + 1], [x, y, z + 1], [x, y, z]], [-1, 0, 0], earth(y - w), 0.92);
      if (s < y) quad([[x, s, z + 1], [x + 1, s, z + 1], [x + 1, y, z + 1], [x, y, z + 1]], [0, 0, 1], earth(y - s), 0.92);
      if (n < y) quad([[x + 1, n, z], [x, n, z], [x, y, z], [x + 1, y, z]], [0, 0, -1], earth(y - n), 0.92);
    }
  }
  return toGeometry(data);
}

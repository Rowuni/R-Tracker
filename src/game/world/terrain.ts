import type { BufferGeometry } from 'three';
import type { Job } from '../core/job';
import { toGeometry } from '../core/kit';
import { MeshData, type Corner } from '../core/mesh-data';
import { hash, mix } from '../core/model';
import { GROUND } from '../models/seasons';
import type { Season } from '../season';
import { HOME_GROUNDS, MARGIN, POND, SHORE_LINE, SOUTH_EDGE, WATER_LEVEL, smooth, within, type Layout, type Plan, type Point, type Rect } from './layout';
import { depths, type Block } from './plan';

const CORNER = 34;
const FAR_MARGIN = 50;
/** Montagnes, au nord des deux villes. */
const HIGHLANDS = 118;

interface Island {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

const islandBetween = (west: number, east: number, north: number, south: number): Island => ({ cx: (west + east) / 2, cz: (north + south) / 2, hx: (east - west) / 2, hz: (south - north) / 2 });

/** La ville, puis l'île d'en face, et l'île d'essai s'il y en a une. */
function islandsOf({ town, far, lab }: Layout): readonly [Island, Island, ...Island[]] {
  return [
    islandBetween(town.west - MARGIN, town.east + MARGIN, town.north - HIGHLANDS, SOUTH_EDGE),
    islandBetween(far.town.west - FAR_MARGIN, far.town.east + 26, far.town.north - HIGHLANDS, far.town.south + 60),
    ...(lab ? [{ cx: lab.ground.x, cz: lab.ground.z, hx: lab.ground.w / 2 + 26, hz: lab.ground.d / 2 + 26 }] : []),
  ];
}

/** Rectangle qui contient tout ce qui dépasse de l'eau. */
function boundsOf(islands: readonly Island[]): Island {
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
  season: Season;
  /** Vrai sur la glace d'un étang ou d'un lac. */
  frozen(x: number, z: number): boolean;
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
function edge({ cx, cz, hx, hz }: Island, x: number, z: number, corner = CORNER): number {
  const qx = Math.abs(x - cx) - hx + corner;
  const qz = Math.abs(z - cz) - hz + corner;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - corner;
}

/** Presqu'île de la maison, soudée au boulevard. Son rivage est plus raide : moins de sable autour du jardin. */
const CAPE = islandBetween(HOME_GROUNDS.x - 26, HOME_GROUNDS.x + 26, 56, HOME_GROUNDS.z + 20.5);
const STEEP = 1.6;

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

type Field = (x: number, z: number) => number;

/** Distance au rivage : côte droite devant la ville, plus sauvage ailleurs. */
function coastOf([main, distant, extra]: readonly Island[], east: number): Field {
  return (x, z) => {
    const rough = (noise(x / 17, z / 17) - 0.5) * 13;
    if (extra && x > extra.cx - extra.hx - 60) return edge(extra, x, z) + rough;
    const wild = z > 30 ? smooth(east + 4, east + 26, Math.abs(x)) : 1;
    return Math.min(edge(main, x, z) + rough * wild, edge(CAPE, x, z, 16) * STEEP + rough * 0.3, edge(distant, x, z) + rough);
  };
}

/** Distance à la rue la plus proche : exacte aux coins des cases, retenue, et lissée entre eux. */
function streetsAway(planAt: (x: number) => Plan): { corner: (i: number, j: number) => number; smoothed: Field } {
  const known = new Map<number, number>();
  const corner = (i: number, j: number): number => {
    const key = (i + 32_768) * 65_536 + j + 32_768;
    let distance = known.get(key);
    if (distance === undefined) {
      distance = planAt(i * COARSE_CELL).nearest({ x: i * COARSE_CELL, z: j * COARSE_CELL }, 160)?.away ?? 160;
      known.set(key, distance);
    }
    return distance;
  };
  const smoothed: Field = (x, z) => {
    const [i, j] = [Math.floor(x / COARSE_CELL), Math.floor(z / COARSE_CELL)];
    const [u, v] = [x / COARSE_CELL - i, z / COARSE_CELL - j];
    return (corner(i, j) * (1 - u) + corner(i + 1, j) * u) * (1 - v) + (corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u) * v;
  };
  return { corner, smoothed };
}

/** Le même point est demandé par le relief, le lac et la campagne : son pâté de maisons ne se cherche qu'une fois. */
function blocksOf(planAt: (x: number) => Plan): (x: number, z: number) => Block | null {
  let [lastX, lastZ] = [NaN, NaN];
  let last: Block | null = null;
  return (x, z) => {
    if (x !== lastX || z !== lastZ) [last, lastX, lastZ] = [planAt(x).blockAt(x, z), x, z];
    return last;
  };
}

/** Lac de chaque pâté de maisons : au point le plus loin des rues, s'il y a la place. */
function basinsOf(blockAt: (x: number, z: number) => Block | null, away: (i: number, j: number) => number): (block: Block) => Basin | null {
  const basins = new Map<Block, Basin | null>();
  const dig = (block: Block): Basin | null => {
    if (block.hill !== 0) return null;
    const [xs, zs] = [block.corners.map((c) => c.x), block.corners.map((c) => c.z)];
    let deepest = { x: 0, z: 0, away: 0 };
    for (let i = Math.ceil(Math.min(...xs) / COARSE_CELL); i * COARSE_CELL < Math.max(...xs); i++) {
      for (let j = Math.ceil(Math.min(...zs) / COARSE_CELL); j * COARSE_CELL < Math.max(...zs); j++) {
        const p = { x: i * COARSE_CELL, z: j * COARSE_CELL };
        if (blockAt(p.x, p.z) === block && away(i, j) > deepest.away) deepest = { ...p, away: away(i, j) };
      }
    }
    const reach = deepest.away - BANK;
    return reach >= POOL ? { x: deepest.x, z: deepest.z, reach, island: reach >= VAST } : null;
  };
  return (block) => {
    let basin = basins.get(block);
    if (basin === undefined) {
      basin = dig(block);
      basins.set(block, basin);
    }
    return basin;
  };
}

/** Hauteur par mètre carré, calculée une seule fois : elle est lue des centaines de milliers de fois. */
function stepped(bounds: Island, raw: (x: number, z: number) => readonly [height: number, step: number]): Field {
  const [west, north] = [Math.floor(bounds.cx - bounds.hx) - 30, Math.floor(bounds.cz - bounds.hz) - 30];
  const [nx, nz] = [Math.ceil(bounds.hx * 2) + 60, Math.ceil(bounds.hz * 2) + 60];
  const heights = new Float32Array(nx * nz).fill(NaN);
  return (x, z) => {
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
}

/** Glace des étangs et des lacs, un peu au-dessus de l'eau : on y marche, et l'on y roule. */
export const ICE = WATER_LEVEL + 0.25;
/** Source chaude au milieu de l'étang : le raton laveur s'y baigne même en hiver. */
export const SPRING = { x: POND.x + 4.2, z: POND.z - 1.5, r: 2.6 } as const;

export function createTerrain(layout: Layout, season: Season = 'summer'): Terrain {
  const icy = season === 'winter';
  const islands = islandsOf(layout);
  const { town, far, lab } = layout;
  const planAt = (x: number): Plan => (x < layout.bridge.x ? far : layout.near);
  const shore = coastOf(islands, town.east);
  const blockAt = blocksOf(planAt);
  const { corner, smoothed: fromStreet } = streetsAway(planAt);
  const basin = basinsOf(blockAt, corner);
  // Une ville plate ; ici et là, une butte au milieu d'un pâté de maisons. Les avenues qui l'entourent restent à plat.
  const relief: Field = (x, z) => {
    const block = blockAt(x, z);
    return block && block.hill > 0 ? depths(block, x, z).reduce((rise, d) => rise * smooth(9, 50, d), block.hill * HUMP) : 0;
  };
  const lake: Field = (x, z) => {
    const block = blockAt(x, z);
    // La rive ondule un peu : une cour carrée ne fait pas un lac carré.
    return block && basin(block) ? fromStreet(x, z) - BANK + (noise(x / 11 + 3, z / 11 + 8) - 0.5) * 4 : -Infinity;
  };
  const flat: readonly Rect[] = [{ x: 0, z: 10, w: 206, d: 2 * (SHORE_LINE - 10) }, HOME_GROUNDS, ...layout.causeways.map((r) => ({ ...r, d: r.d + 10 })), layout.camp, ...(lab ? [lab.ground] : [])];
  const outskirts: Field = (x, z) => {
    // Au milieu d'un pâté de maisons, on est toujours en ville.
    if (blockAt(x, z)) return 0;
    let nearest = Infinity;
    for (const r of flat) nearest = Math.min(nearest, Math.hypot(Math.max(Math.abs(x - r.x) - r.w / 2, 0), Math.max(Math.abs(z - r.z) - r.d / 2, 0)));
    return Math.min(nearest, Math.max(0, fromStreet(x, z) - YARD));
  };
  /** Hauteur, et marche à laquelle l'arrondir. */
  const wild = (x: number, z: number): readonly [number, number] => {
    const d = shore(x, z);
    const pond = Math.hypot(x - POND.x, (z - POND.z) * 1.15);
    if (pond < POND.r + 3) return [-1.9 * smooth(POND.r + 2.5, POND.r - 2.5, pond), COARSE];
    if (d > -13) return [-3.6 + 3.6 * smooth(9, -13, d), COARSE];
    const inside = lake(x, z);
    if (inside > -2) {
      const { x: cx, z: cz, island } = basin(blockAt(x, z)!)!;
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
  const raw = (x: number, z: number): readonly [number, number] => {
    const [h, step] = wild(x, z);
    if (!icy || h >= ICE || Math.hypot(x - SPRING.x, z - SPRING.z) < SPRING.r) return [h, step];
    return Math.hypot(x - POND.x, z - POND.z) < POND.r + 3 || lake(x, z) > -2 ? [ICE, 0.05] : [h, step];
  };
  const bounds = boundsOf(islands);
  const height = stepped(bounds, raw);
  return { season, frozen: (x, z) => icy && Math.abs(height(x, z) - ICE) < 0.01, islands, bounds, west: town.west, east: town.east + MARGIN + 40, shore, lake, basin, outskirts, height, relief };
}

const SAND = 0xf0dca6;
const ROCK = 0xa3a29a;
const SNOW = 0xf2f6fa;

/** Part de l'herbe que couvre chaque sorte de pétale ou de feuille. */
const FALLEN = 0.01;
/** L'herbe par grandes taches ; au printemps et en automne, des pétales ou des feuilles y sont tombés. */
function grass({ season }: Terrain, x: number, z: number): number {
  const { grass: tones, specks } = GROUND[season];
  const base = tones[Math.floor(noise(x / 9, z / 9) * 2.99)];
  const fallen = hash(Math.floor(x), Math.floor(z), 17);
  return fallen < specks.length * FALLEN ? mix(base, specks[Math.floor(fallen / FALLEN)], 0.75) : base;
}

/** Vrai sur le sable : le tour de l'île, et toute la plage au sud du boulevard. */
export const sandy = (terrain: Terrain, x: number, z: number): boolean => terrain.shore(x, z) > -10 || (z > SHORE_LINE && x > terrain.west && x < terrain.east);

/** Teinte par grandes taches ; la matière nuance ensuite chaque cube. */
function groundColor(terrain: Terrain, x: number, z: number, h: number): number {
  if (h < WATER_LEVEL - 0.3) return mix(0xcdbb86, 0x5f9aa0, smooth(-1.2, -3.6, h));
  if (terrain.frozen(x, z)) return mix(0xbfe1ef, 0xe6f4fa, noise(x / 3.5, z / 9));
  if (within(HOME_GROUNDS, x, z, 1.5)) return grass(terrain, x, z);
  if (sandy(terrain, x, z) || (h < -0.25 && Math.hypot(x - POND.x, z - POND.z) > POND.r + 4)) return mix(mix(SAND, 0xe4cb8d, 0.3), SNOW, GROUND[terrain.season].dusting);
  // L'hiver, la neige descend jusqu'au pied des montagnes.
  if (h > (terrain.season === 'winter' ? 7 : 25) + noise(x / 7, z / 7) * 4) return SNOW;
  if (h > 13 + noise(x / 11, z / 11) * 5) return mix(ROCK, 0x8d9b7c, 0.35);
  return grass(terrain, x, z);
}

/** Sous cette hauteur, l'eau cache tout. */
const SUNK = WATER_LEVEL - 0.6;

/** L'herbe d'un carré, rangée par rangée, en terrasses de cubes d'un mètre. */
class Ground {
  readonly data = new MeshData();
  private readonly terrain: Terrain;
  private readonly frame: { x0: number; z0: number; size: number };
  private readonly heights: Float32Array;

  constructor(terrain: Terrain, frame: { x0: number; z0: number; size: number }) {
    this.terrain = terrain;
    this.frame = frame;
    this.heights = new Float32Array((frame.size + 2) ** 2);
  }

  private at(i: number, j: number): number {
    return this.heights[i + 1 + (j + 1) * (this.frame.size + 2)];
  }

  /** Une case de plus de chaque côté : les talus du bord regardent leurs voisines. */
  *survey(): Job {
    const { x0, z0, size } = this.frame;
    for (let j = -1; j <= size; j++) {
      if (j % 16 === 0) yield;
      for (let i = -1; i <= size; i++) this.heights[i + 1 + (j + 1) * (size + 2)] = this.terrain.height(x0 + i + 0.5, z0 + j + 0.5);
    }
  }

  tintsOf(j: number): Uint32Array {
    const { x0, z0, size } = this.frame;
    return Uint32Array.from({ length: size }, (_, i) => (this.at(i, j) < SUNK ? 0 : groundColor(this.terrain, x0 + i + 0.5, z0 + j + 0.5, this.at(i, j))));
  }

  layRow(j: number, tints: Uint32Array, covered: Uint8Array): void {
    const { x0, z0, size } = this.frame;
    const z = z0 + j;
    const hidden = (i: number) => this.at(i, j) < SUNK || covered[i + j * size] === 1;
    for (let i = 0; i < size;) {
      let end = i + 1;
      if (!hidden(i)) {
        const y = this.at(i, j);
        while (end < size && !hidden(end) && this.at(end, j) === y && tints[end] === tints[i]) end++;
        this.data.quad([[x0 + i, y, z], [x0 + i, y, z + 1], [x0 + end, y, z + 1], [x0 + end, y, z]], [0, 1, 0], tints[i]);
      }
      i = end;
    }
  }

  /** Sous une rue, rien : son bord descend déjà jusqu'au sol, et une marche d'herbe la traverserait. */
  bankRow(j: number, tints: Uint32Array, covered: Uint8Array): void {
    const { x0, z0, size } = this.frame;
    for (let i = 0; i < size; i++) {
      const y = this.at(i, j);
      if (y < SUNK || covered[i + j * size] === 1) continue;
      const [west, east, north, south] = [x0 + i, x0 + i + 1, z0 + j, z0 + j + 1];
      const bank = (beside: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], normal: Corner) => {
        const low = Math.max(beside, SUNK - 0.5);
        if (low >= y) return;
        // Une marche basse reste de l'herbe ; un talus montre sa terre.
        const color = y > -0.5 && y <= 13 && y - low > FINE * 2 ? mix(tints[i], 0x9a6f47, 0.6) : tints[i];
        this.data.quad([[ax, low, az], [bx, low, bz], [bx, y, bz], [ax, y, az]], normal, color, 0.92);
      };
      bank(this.at(i + 1, j), [east, south], [east, north], [1, 0, 0]);
      bank(this.at(i - 1, j), [west, north], [west, south], [-1, 0, 0]);
      bank(this.at(i, j + 1), [west, south], [east, south], [0, 0, 1]);
      bank(this.at(i, j - 1), [east, north], [west, north], [0, 0, -1]);
    }
  }
}

/** Le sol d'un carré de ville ; `covered` : cases entièrement sous un trottoir ou une rue. */
export function* groundGeometry(terrain: Terrain, x0: number, z0: number, size: number, covered: Uint8Array): Job<BufferGeometry> {
  const ground = new Ground(terrain, { x0, z0, size });
  yield* ground.survey();
  yield;
  for (let j = 0; j < size; j++) {
    if (j % 8 === 0) yield;
    const tints = ground.tintsOf(j);
    ground.layRow(j, tints, covered);
    ground.bankRow(j, tints, covered);
  }
  return toGeometry(ground.data);
}

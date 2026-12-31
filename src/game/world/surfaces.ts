import type { BufferGeometry } from 'three';
import type { Job } from '../core/job';
import { toGeometry } from '../core/kit';
import { MeshData, type Corner, type Corners } from '../core/mesh-data';
import { ESPLANADE, KERB, PLAZA, ROAD, SIDEWALK as WIDTH, within, type Layout, type Plan, type Point, type Rect, type Street } from './layout';
import type { Terrain } from './terrain';

/** Du moins au plus prioritaire : là où deux surfaces se croisent, une seule est posée. */
export const GRASS = 0;
export const SIDEWALK = 1;
export const WALK = 2;
export const STREET = 3;
type Surface = typeof GRASS | typeof SIDEWALK | typeof WALK | typeof STREET;

const COLORS: Readonly<Record<Surface, number>> = { [GRASS]: 0, [SIDEWALK]: 0xd8d0c0, [WALK]: 0xe9d9b8, [STREET]: 0x6d7280 };
/** Au-dessus du sol, en mètres : le trottoir dépasse de la chaussée. */
export const RAISED: Readonly<Record<Surface, number>> = { [GRASS]: 0, [SIDEWALK]: 0.09, [WALK]: 0.09, [STREET]: 0.03 };
/** Ce que l'on voit du sol : l'herbe et ses marches, ou le revêtement qui suit la pente. */
export function floorAt(surfaces: Surfaces, terrain: Pick<Terrain, 'height' | 'relief'>, x: number, z: number): number {
  const kind = surfaces.at(x, z);
  return kind === GRASS ? terrain.height(x, z) : terrain.relief(x, z) + RAISED[kind];
}
const PAINT = 0xf3efe2;
const DASH = { length: 1.6, step: 3.6, width: 0.18 } as const;
/** Côté d'une case de revêtement : les courbes se dessinent en marches d'escalier, comme tout le reste. */
const TILE = 0.5;
/** Cases réunies d'un trait, au plus : au-delà, la pente se verrait. */
const RUN = 8;
/** Jusqu'où descend le bord d'un trottoir, sous le sol. */
const SKIRT = 0.45;

/** Trait blanc au sol, tourné comme sa rue. */
interface Mark {
  x: number;
  z: number;
  /** Direction de sa longueur. */
  ux: number;
  uz: number;
  length: number;
  width: number;
}

/** Hauteur du sol en un point. */
type Relief = (x: number, z: number) => number;

/** Ce qui recouvre le sol : trottoirs, places et chaussées. */
export class Surfaces {
  private readonly layout: Layout;
  private readonly roads: readonly Rect[];
  private readonly walks: readonly Rect[];
  private readonly sidewalks: readonly Rect[];

  constructor(layout: Layout) {
    this.layout = layout;
    const inner = (PLAZA + ROAD + WIDTH) * 2;
    const { lab } = layout;
    const extra = lab ? { square: { ...lab.plaza, w: PLAZA * 2, d: PLAZA * 2 }, avenue: lab.avenue } : null;
    this.roads = [...layout.causeways, ...(extra ? [extra.avenue] : [])];
    this.walks = [{ x: 0, z: 0, w: PLAZA * 2, d: PLAZA * 2 }, { ...ESPLANADE, w: 8 }, ...(extra ? [extra.square] : [])];
    this.sidewalks = [{ x: 0, z: 0, w: inner, d: inner }, ESPLANADE, ...this.roads.map((r) => ({ ...r, d: r.d + WIDTH * 2 })), ...(extra ? [{ ...extra.square, w: extra.square.w + WIDTH * 2, d: extra.square.d + WIDTH * 2 }] : [])];
  }

  private planAt(x: number): Plan {
    return x < this.layout.bridge.x ? this.layout.far : this.layout.near;
  }

  at(x: number, z: number, margin = 0): Surface {
    const away = this.planAt(x).distance(x, z, KERB + margin + 0.01) - margin;
    if (away < ROAD / 2 || this.roads.some((r) => within(r, x, z, margin))) return STREET;
    if (this.walks.some((r) => within(r, x, z, margin))) return WALK;
    return away < KERB || this.sidewalks.some((r) => within(r, x, z, margin)) ? SIDEWALK : GRASS;
  }

  /** Nature de chaque case d'un carré, bordure comprise : une case de plus de chaque côté. */
  private *survey(x0: number, z0: number, side: number): Job<Uint8Array> {
    const cells = new Uint8Array((side + 2) ** 2);
    for (let j = -1; j <= side; j++) {
      for (let i = -1; i <= side; i++) cells[i + 1 + (j + 1) * (side + 2)] = this.at(x0 + (i + 0.5) * TILE, z0 + (j + 0.5) * TILE);
      if (j % 8 === 0) yield;
    }
    return cells;
  }

  /** Revêtement d'un carré de ville, posé sur la pente ; `covered` : mètres carrés d'herbe entièrement cachés. */
  *pave(x0: number, z0: number, size: number, relief: Relief, covered: Uint8Array): Job<BufferGeometry | null> {
    const side = size / TILE;
    const cells = yield* this.survey(x0, z0, side);
    if (cells.every((kind) => kind === GRASS)) return null;
    const paving = new Paving(cells, { x0, z0, side }, relief);
    paving.hideGrass(size, covered);
    for (let j = 0; j < side; j++) {
      if (j % 8 === 0) yield;
      paving.layRow(j);
      paving.edgeRow(j);
    }
    return toGeometry(paving.data);
  }

  /** Lignes pointillées des avenues et passages piétons d'un carré ; chaque trait appartient à un seul. */
  markings(x0: number, z0: number, size: number): Mark[] {
    const { near, far, causeways } = this.layout;
    const marks: Mark[] = [];
    const [x1, z1] = [x0 + size, z0 + size];
    const paint = (mark: Mark) => { if (mark.x >= x0 && mark.x < x1 && mark.z >= z0 && mark.z < z1) marks.push(mark); };
    /** Des bandes dans le sens des voitures, côte à côte d'un trottoir à l'autre. */
    const zebra = ({ x, z, ux, uz }: Point & { ux: number; uz: number }) => {
      for (const k of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) paint({ x: x + uz * k * 1.15, z: z - ux * k * 1.15, ux, uz, length: 3.2, width: 0.6 });
    };
    for (const plan of [near, far]) {
      for (const street of plan.crossing(x0 - ROAD, z0 - ROAD, x1 + ROAD, z1 + ROAD)) {
        if (!street.avenue) continue;
        const crossings = crosswalks(plan, street);
        crossings.forEach((at) => zebra(street.at(at)));
        for (let at = ROAD + 2; at < street.length - ROAD - 1; at += DASH.step) {
          if (crossings.every((c) => Math.abs(c - at) > 3.2)) paint({ ...street.at(at), length: DASH.length, width: DASH.width });
        }
      }
    }
    for (const { x, z, w } of causeways) {
      // La rue a déjà ses propres traits.
      for (let v = x - w / 2 + 3; v < x + w / 2 - 3; v += DASH.step) paint({ x: v, z, ux: 1, uz: 0, length: DASH.length, width: DASH.width });
    }
    return marks;
  }
}

/** Passages piétons d'une avenue : autour de la place et vers la mer, puis aux grands carrefours. */
export function crosswalks(plan: Plan, street: Street): number[] {
  const { x, z } = street.middle;
  if (Math.abs(x) < 0.5 || (Math.abs(z) < 0.5 && Math.abs(x) < PLAZA + ROAD)) return [street.length / 2];
  if (street.length < 48) return [];
  return ([[0, 9.5], [1, street.length - 9.5]] as const).flatMap(([end, at]) => (plan.nodes[street.ends[end]].streets.length > 3 ? [at] : []));
}

/** Le dallage d'un carré, rangée par rangée. */
class Paving {
  readonly data = new MeshData();
  private readonly cells: Uint8Array;
  private readonly frame: { x0: number; z0: number; side: number };
  private readonly relief: Relief;
  /** Hauteurs aux coins des cases, partagées par les voisines : aucune fente entre deux. */
  private readonly heights: Float32Array;

  constructor(cells: Uint8Array, frame: { x0: number; z0: number; side: number }, relief: Relief) {
    this.cells = cells;
    this.frame = frame;
    this.relief = relief;
    this.heights = new Float32Array((frame.side + 1) ** 2).fill(NaN);
  }

  private kind(i: number, j: number): Surface {
    return this.cells[i + 1 + (j + 1) * (this.frame.side + 2)] as Surface;
  }

  private height(i: number, j: number): number {
    const { x0, z0, side } = this.frame;
    const at = i + j * (side + 1);
    if (Number.isNaN(this.heights[at])) this.heights[at] = this.relief(x0 + i * TILE, z0 + j * TILE);
    return this.heights[at];
  }

  /** Note les mètres carrés que le dallage recouvre en entier. */
  hideGrass(size: number, covered: Uint8Array): void {
    const per = 1 / TILE;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) if ([0, 1].every((a) => [0, 1].every((b) => this.kind(i * per + a, j * per + b) !== GRASS))) covered[i + j * size] = 1;
    }
  }

  /** Coins de quelques cases d'une rangée, à la hauteur de leur revêtement. */
  private corners(i: number, end: number, j: number): Corners {
    const { x0, z0 } = this.frame;
    const [west, east, north, south, up] = [x0 + i * TILE, x0 + end * TILE, z0 + j * TILE, z0 + (j + 1) * TILE, RAISED[this.kind(i, j)]];
    return [[west, this.height(i, j) + up, north], [west, this.height(i, j + 1) + up, south], [east, this.height(end, j + 1) + up, south], [east, this.height(end, j) + up, north]];
  }

  layRow(j: number): void {
    const { side } = this.frame;
    // Sur une pente, une case à la fois : deux traits de longueurs différentes laisseraient un jour entre eux.
    const flat = (i: number) => this.height(i, j) === 0 && this.height(i, j + 1) === 0;
    for (let i = 0; i < side;) {
      const kind = this.kind(i, j);
      let end = i + 1;
      if (kind !== GRASS) {
        while (end < side && end - i < RUN && this.kind(end, j) === kind && flat(i) && flat(end) && flat(end + 1)) end++;
        this.data.quad(this.corners(i, end, j), [0, 1, 0], COLORS[kind]);
      }
      i = end;
    }
  }

  /** Bordures : seulement vers une case plus basse. */
  edgeRow(j: number): void {
    for (let i = 0; i < this.frame.side; i++) {
      const kind = this.kind(i, j);
      if (kind === GRASS) continue;
      const [nw, sw, se, ne] = this.corners(i, i + 1, j);
      const edge = (other: Surface, from: Corner, to: Corner, normal: Corner) => {
        if (RAISED[other] >= RAISED[kind]) return;
        const drop = other === GRASS ? SKIRT : 0.1;
        this.data.quad([[from[0], from[1] - drop, from[2]], [to[0], to[1] - drop, to[2]], to, from], normal, COLORS[kind], 0.86);
      };
      edge(this.kind(i + 1, j), se, ne, [1, 0, 0]);
      edge(this.kind(i - 1, j), nw, sw, [-1, 0, 0]);
      edge(this.kind(i, j + 1), sw, se, [0, 0, 1]);
      edge(this.kind(i, j - 1), ne, nw, [0, 0, -1]);
    }
  }
}

/** Traits blancs, couchés sur la pente un doigt au-dessus de la chaussée. */
export function paintGeometry(marks: readonly Mark[], relief: Relief): BufferGeometry {
  const data = new MeshData();
  for (const { x, z, ux, uz, length, width } of marks) {
    const corner = (along: number, across: number): Corner => {
      const [px, pz] = [x + ux * along * length * 0.5 - uz * across * width * 0.5, z + uz * along * length * 0.5 + ux * across * width * 0.5];
      return [px, relief(px, pz) + RAISED[STREET] + 0.025, pz];
    };
    data.quad([corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)], [0, 1, 0], PAINT);
  }
  return toGeometry(data);
}

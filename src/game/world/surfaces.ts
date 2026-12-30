import type { BufferGeometry } from 'three';
import type { Job } from '../core/job';
import { toGeometry } from '../core/kit';
import { MeshData, linear } from '../core/mesh-data';
import { ESPLANADE, KERB, PLAZA, ROAD, SIDEWALK as WIDTH, within, type Layout, type Plan, type Point, type Rect, type Street } from './layout';
import type { Terrain } from './terrain';

/** Du moins au plus prioritaire : là où deux surfaces se croisent, une seule est posée. */
export const GRASS = 0;
export const SIDEWALK = 1;
export const WALK = 2;
export const STREET = 3;
export type Surface = typeof GRASS | typeof SIDEWALK | typeof WALK | typeof STREET;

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
export const TILE = 0.5;
/** Cases réunies d'un trait, au plus : au-delà, la pente se verrait. */
const RUN = 8;
/** Jusqu'où descend le bord d'un trottoir, sous le sol. */
const SKIRT = 0.45;

/** Trait blanc au sol, tourné comme sa rue. */
export interface Mark {
  x: number;
  z: number;
  /** Direction de sa longueur. */
  ux: number;
  uz: number;
  length: number;
  width: number;
}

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
  *pave(x0: number, z0: number, size: number, relief: (x: number, z: number) => number, covered: Uint8Array): Job<BufferGeometry | null> {
    const side = size / TILE;
    const cells = yield* this.survey(x0, z0, side);
    if (cells.every((kind) => kind === GRASS)) return null;
    const kindAt = (i: number, j: number) => cells[i + 1 + (j + 1) * (side + 2)] as Surface;
    const per = 1 / TILE;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) if ([0, 1].every((a) => [0, 1].every((b) => kindAt(i * per + a, j * per + b) !== GRASS))) covered[i + j * size] = 1;
    }
    // Hauteurs aux coins des cases, partagées par les voisines : aucune fente entre deux.
    const heights = new Float32Array((side + 1) ** 2).fill(NaN);
    const heightAt = (i: number, j: number) => {
      const at = i + j * (side + 1);
      if (Number.isNaN(heights[at])) heights[at] = relief(x0 + i * TILE, z0 + j * TILE);
      return heights[at];
    };
    const data = new MeshData();
    const quad = (points: readonly (readonly [number, number, number])[], n: readonly [number, number, number], color: number, shade = 1) => {
      const [r, g, b] = linear(color);
      const [p, q, s, t] = points.map((point) => data.vertex(...point, ...n, r * shade, g * shade, b * shade));
      data.triangle(p, q, s);
      data.triangle(p, s, t);
    };
    for (let j = 0; j < side; j++) {
      if (j % 8 === 0) yield;
      const [z, south] = [z0 + j * TILE, z0 + (j + 1) * TILE];
      for (let i = 0; i < side;) {
        const kind = kindAt(i, j);
        if (kind === GRASS) {
          i++;
          continue;
        }
        let end = i + 1;
        // Sur une pente, une case à la fois : deux traits de longueurs différentes laisseraient un jour entre eux.
        const flat = (n: number) => heightAt(n, j) === 0 && heightAt(n, j + 1) === 0;
        while (end < side && end - i < RUN && kindAt(end, j) === kind && flat(i) && flat(end) && flat(end + 1)) end++;
        const [west, east, up] = [x0 + i * TILE, x0 + end * TILE, RAISED[kind]];
        const [nw, sw, se, ne] = [heightAt(i, j) + up, heightAt(i, j + 1) + up, heightAt(end, j + 1) + up, heightAt(end, j) + up];
        quad([[west, nw, z], [west, sw, south], [east, se, south], [east, ne, z]], [0, 1, 0], COLORS[kind]);
        i = end;
      }
      // Bordures : seulement vers une case plus basse.
      for (let i = 0; i < side; i++) {
        const kind = kindAt(i, j);
        if (kind === GRASS) continue;
        const [west, east, up] = [x0 + i * TILE, x0 + (i + 1) * TILE, RAISED[kind]];
        const drop = (other: Surface) => (RAISED[other] < up ? (other === GRASS ? SKIRT : 0.1) : 0);
        const [e, w, s, n] = [drop(kindAt(i + 1, j)), drop(kindAt(i - 1, j)), drop(kindAt(i, j + 1)), drop(kindAt(i, j - 1))];
        const [nw, sw, se, ne] = [heightAt(i, j) + up, heightAt(i, j + 1) + up, heightAt(i + 1, j + 1) + up, heightAt(i + 1, j) + up];
        const color = COLORS[kind];
        if (e) quad([[east, se - e, south], [east, ne - e, z], [east, ne, z], [east, se, south]], [1, 0, 0], color, 0.86);
        if (w) quad([[west, nw - w, z], [west, sw - w, south], [west, sw, south], [west, nw, z]], [-1, 0, 0], color, 0.86);
        if (s) quad([[west, sw - s, south], [east, se - s, south], [east, se, south], [west, sw, south]], [0, 0, 1], color, 0.86);
        if (n) quad([[east, ne - n, z], [west, nw - n, z], [west, nw, z], [east, ne, z]], [0, 0, -1], color, 0.86);
      }
    }
    return toGeometry(data);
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

/** Traits blancs, couchés sur la pente un doigt au-dessus de la chaussée. */
export function paintGeometry(marks: readonly Mark[], relief: (x: number, z: number) => number): BufferGeometry {
  const data = new MeshData();
  const [r, g, b] = linear(PAINT);
  for (const { x, z, ux, uz, length, width } of marks) {
    const corner = (along: number, across: number) => {
      const [px, pz] = [x + ux * along * length * 0.5 - uz * across * width * 0.5, z + uz * along * length * 0.5 + ux * across * width * 0.5];
      return data.vertex(px, relief(px, pz) + RAISED[STREET] + 0.025, pz, 0, 1, 0, r, g, b);
    };
    const [p, q, s, t] = [corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)];
    data.triangle(p, q, s);
    data.triangle(p, s, t);
  }
  return toGeometry(data);
}

import { toSegment, type Point } from './measures';

/** Quartier : il décide de l'allure des bâtiments. */
export type District = 'old' | 'business' | 'sea' | 'suburb' | 'far';

/** Ligne brisée que l'on parcourt au mètre près. */
export class Line {
  readonly path: readonly Point[];
  /** Distance parcourue à chaque point. */
  readonly steps: readonly number[];
  readonly length: number;

  constructor(path: readonly Point[]) {
    this.path = path;
    const steps = [0];
    for (let i = 1; i < path.length; i++) steps.push(steps[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
    this.steps = steps;
    this.length = steps[steps.length - 1];
  }

  /** Point à cette distance du début, et direction de la rue à cet endroit. */
  at(distance: number): Point & { ux: number; uz: number } {
    const { path, steps } = this;
    let [low, high] = [1, path.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (steps[middle] < distance) low = middle + 1;
      else high = middle;
    }
    const [a, b, length] = [path[low - 1], path[low], steps[low] - steps[low - 1]];
    const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    const past = distance - steps[low - 1];
    return { x: a.x + ux * past, z: a.z + uz * past, ux, uz };
  }

  /** Point décalé du milieu de la chaussée : `aside` mètres à gauche, ou à droite s'il est négatif. */
  beside(distance: number, aside: number): Point {
    const { x, z, ux, uz } = this.at(distance);
    return { x: x + uz * aside, z: z - ux * aside };
  }

  /** Distance d'un point à cette ligne. */
  away(p: Point): number {
    const { path, steps } = this;
    let least = Infinity;
    // Sans rien allouer : tracer une ville pose cette question des millions de fois.
    for (let i = 1; i < path.length; i++) {
      const [a, b, length] = [path[i - 1], path[i], steps[i] - steps[i - 1]];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)));
      const ex = a.x + dx * t - p.x;
      const ez = a.z + dz * t - p.z;
      least = Math.min(least, ex * ex + ez * ez);
    }
    return Math.sqrt(least);
  }

  /** Points d'un bout à l'autre d'une portion, virages compris. */
  between(from: number, to: number): Point[] {
    const inner = this.path.filter((_, i) => this.steps[i] > from + 0.05 && this.steps[i] < to - 0.05);
    const [{ x, z }, end] = [this.at(from), this.at(to)];
    return [{ x, z }, ...inner, { x: end.x, z: end.z }];
  }
}

/** Une rue, d'un carrefour au suivant : elle n'a qu'un nom. */
export class Street extends Line {
  readonly id: number;
  /** Carrefours à ses deux bouts. */
  readonly ends: readonly [number, number];
  /** Grande avenue droite, ou petite rue sinueuse. */
  readonly avenue: boolean;
  /** Ses terrains, dans l'ordre de la rue. */
  readonly lots: readonly number[];
  readonly middle: Point;

  constructor(id: number, path: readonly Point[], ends: readonly [number, number], avenue: boolean, lots: readonly number[]) {
    super(path);
    this.id = id;
    this.ends = ends;
    this.avenue = avenue;
    this.lots = lots;
    const { x, z } = this.at(this.length / 2);
    this.middle = { x, z };
  }
}

export interface Lot extends Point {
  index: number;
  /** Direction de la façade : 0 au sud, π au nord. x et z sont ceux de la façade, au bord du trottoir. */
  yaw: number;
  district: District;
  street: number;
  /** Où il se trouve dans la rue, et de quel côté : 1 à gauche, -1 à droite. */
  at: number;
  side: 1 | -1;
}

/** Carrefour, et les rues qui s'y rejoignent. */
export interface Junction extends Point {
  streets: readonly number[];
}

/** Point de la chaussée le plus proche d'un autre. */
export interface Foot extends Point {
  street: number;
  /** Distance depuis le début de la rue. */
  at: number;
  away: number;
}

/** Pâté de maisons entre quatre avenues, coins dans l'ordre : sud-ouest, sud-est, nord-est, nord-ouest. */
export interface Block {
  rank: number;
  corners: readonly [Point, Point, Point, Point];
  /** Hauteur de sa colline ; 0 s'il est plat. */
  hill: number;
}

/** Distance à chaque côté d'un pâté de maisons, négative dehors. */
export function depths({ corners }: Pick<Block, 'corners'>, x: number, z: number): number[] {
  return corners.map((a, i) => {
    const b = corners[(i + 1) % 4];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    return ((x - a.x) * dz - (z - a.z) * dx) / Math.hypot(dx, dz);
  });
}

interface Segment {
  a: Point;
  b: Point;
  street: number;
  from: number;
  length: number;
}

/** Côté d'une case de l'index des rues, puis de celui des pâtés de maisons. */
const [CELL, WIDE] = [16, 64];
const key = (i: number, j: number): number => (i + 32_768) * 65_536 + j + 32_768;

/** Un quartier d'un seul tenant : ses rues, ses carrefours et de quoi les retrouver vite. */
export class Plan {
  readonly streets: readonly Street[];
  readonly nodes: readonly Junction[];
  readonly lots: readonly Lot[];
  readonly blocks: readonly Block[];
  /** Emprise construite. */
  readonly town: Readonly<{ west: number; east: number; north: number; south: number }>;
  /** Bout du boulevard, d'où part la route du pont. */
  readonly gate: Point;
  private readonly segments = new Map<number, Segment[]>();
  private readonly nearby = new Map<number, Block[]>();

  constructor({ streets, nodes, lots, blocks, town, gate }: Pick<Plan, 'streets' | 'nodes' | 'lots' | 'blocks' | 'town' | 'gate'>) {
    this.streets = streets;
    this.nodes = nodes;
    this.lots = lots;
    this.blocks = blocks;
    this.town = town;
    this.gate = gate;
    for (const { id, path, steps } of streets) {
      for (let i = 1; i < path.length; i++) {
        const [a, b, length] = [path[i - 1], path[i], steps[i] - steps[i - 1]];
        const segment: Segment = { a, b, street: id, from: steps[i - 1], length };
        const cells = new Set<number>();
        for (let d = 0; d <= length + 2; d += 2) {
          const t = Math.min(1, d / length);
          cells.add(key(Math.floor((a.x + (b.x - a.x) * t) / CELL), Math.floor((a.z + (b.z - a.z) * t) / CELL)));
        }
        for (const cell of cells) {
          const list = this.segments.get(cell);
          if (list) list.push(segment);
          else this.segments.set(cell, [segment]);
        }
      }
    }
    for (const block of blocks) {
      const [xs, zs] = [block.corners.map((c) => c.x), block.corners.map((c) => c.z)];
      for (let i = Math.floor(Math.min(...xs) / WIDE); i <= Math.floor(Math.max(...xs) / WIDE); i++) {
        for (let j = Math.floor(Math.min(...zs) / WIDE); j <= Math.floor(Math.max(...zs) / WIDE); j++) this.nearby.set(key(i, j), [...(this.nearby.get(key(i, j)) ?? []), block]);
      }
    }
  }

  private *cells(x0: number, z0: number, x1: number, z1: number): Generator<readonly Segment[]> {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const list = this.segments.get(key(i, j));
        if (list) yield list;
      }
    }
  }

  /** Distance à la rue la plus proche, ou Infinity au-delà de `reach`. Lu des milliers de fois par image de ville. */
  distance(x: number, z: number, reach: number): number {
    let least = reach * reach;
    const [i1, j1] = [Math.floor((x + reach) / CELL), Math.floor((z + reach) / CELL)];
    for (let i = Math.floor((x - reach) / CELL); i <= i1; i++) {
      for (let j = Math.floor((z - reach) / CELL); j <= j1; j++) {
        const list = this.segments.get(key(i, j));
        if (!list) continue;
        for (const { a, b, length } of list) {
          const [dx, dz] = [b.x - a.x, b.z - a.z];
          const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (length * length)));
          const [ex, ez] = [a.x + dx * t - x, a.z + dz * t - z];
          least = Math.min(least, ex * ex + ez * ez);
        }
      }
    }
    return least < reach * reach ? Math.sqrt(least) : Infinity;
  }

  /** Point de la chaussée le plus proche, en cherchant de plus en plus loin ; null au-delà de `reach`. */
  nearest({ x, z }: Point, reach = 4000): Foot | null {
    for (let radius = Math.min(16, reach); ; radius = Math.min(reach, radius * 2)) {
      let best: Foot | null = null;
      for (const list of this.cells(x - radius, z - radius, x + radius, z + radius)) {
        for (const { a, b, street, from, length } of list) {
          const { t, distance } = toSegment({ x, z }, a, b);
          if (distance < (best?.away ?? radius)) best = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, street, at: from + length * t, away: distance };
        }
      }
      if (best || radius >= reach) return best;
    }
  }

  /** Rues qui passent dans ce rectangle. */
  crossing(x0: number, z0: number, x1: number, z1: number): Street[] {
    if ((x1 - x0) * (z1 - z0) > 4e6) return [...this.streets];
    const found = new Set<number>();
    for (const list of this.cells(x0, z0, x1, z1)) for (const { street } of list) found.add(street);
    return [...found].map((id) => this.streets[id]);
  }

  /** Pâté de maisons où tombe ce point ; null en pleine campagne. */
  blockAt(x: number, z: number): Block | null {
    return this.nearby.get(key(Math.floor(x / WIDE), Math.floor(z / WIDE)))?.find((block) => depths(block, x, z).every((d) => d >= 0)) ?? null;
  }
}

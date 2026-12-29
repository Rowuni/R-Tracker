import { hash } from '../core/model';
import { BOULEVARD, CENTER, FRONT, KERB, RING, SLOT, smooth, within, type Point, type Rect } from './measures';
import { Line, Plan, Street, depths, type Block, type District, type Lot } from './plan';

/**
 * Un quartier qui grandit, pâté de maisons par pâté de maisons. De longues avenues se croisent de travers ;
 * entre elles, une rue sinueuse et sa ruelle. Un pâté déjà dessiné ne bouge plus jamais.
 */

/** Emprise réservée à un bâtiment, du trottoir vers le fond. */
const PLOT = { half: 5.9, depth: 9.4 } as const;
/** Longueur d'un pâté de maisons, d'ouest en est puis du sud au nord. */
const [LONG, DEEP] = [140, 108];
/** Écart entre deux points d'une courbe. */
const PACE = 4;

/** Avenue : `h` d'ouest en est, `v` du sud au nord, depuis le croisement (i, j). */
interface Edge {
  way: 'h' | 'v';
  i: number;
  j: number;
}
const nameOf = ({ way, i, j }: Edge): string => `${way}${i}:${j}`;

export interface Grid {
  /** D'où l'on mesure les distances : les premiers pâtés de maisons sont au plus près. */
  heart: Point;
  seed: number;
  node(i: number, j: number): Point;
  /** Colonnes possibles. */
  columns: readonly [number, number];
  /** Avenue tracée à la règle. */
  straight(edge: Edge): boolean;
  /** Carrefours toujours là, en mètres depuis le début de l'avenue. */
  cuts(edge: Edge): readonly number[];
  /** Pâtés dessinés à la main ; ils ne comptent que pour un, le premier. */
  center: { tiles: readonly (readonly [number, number])[]; roads: Readonly<Record<string, readonly Point[]>>; crossings: Readonly<Record<string, readonly number[]>>; plots: readonly (readonly [string, 1 | -1])[] } | null;
  reserved: readonly Rect[];
  /** Impose l'allure d'un pâté de maisons. */
  wish(i: number, j: number): Pattern | null;
  /** Côtés où aucune rue ne peut déboucher. */
  closed(i: number, j: number): readonly Side[];
  district(lot: Point, sea: boolean): District;
}

type Side = 'south' | 'east' | 'north' | 'west';
type Pattern = 'across' | 'up' | 'arc' | 'hill' | 'park';

interface Road {
  name: string;
  line: Line;
  avenue: boolean;
}

interface Tile {
  roads: readonly string[];
  /** Ce que ce pâté ajoute aux avenues et à ses propres rues : un carrefour, à cette distance. */
  crossings: readonly (readonly [string, number])[];
  lots: readonly (Omit<Lot, 'index' | 'street'> & { road: string })[];
  block: Omit<Block, 'rank'> | null;
}

const OPPOSITE: Readonly<Record<Side, Side>> = { south: 'north', north: 'south', east: 'west', west: 'east' };

/** Courbe douce qui passe par tous ces points. */
function curve(points: readonly Point[]): Point[] {
  const path: Point[] = [points[0]];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, a, b, q] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / PACE));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mix = (k: 'x' | 'z') => 0.5 * (2 * a[k] + (b[k] - p[k]) * t + (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k]) * t * t + (3 * a[k] - p[k] - 3 * b[k] + q[k]) * t ** 3);
      path.push({ x: mix('x'), z: mix('z') });
    }
  }
  return path;
}

/** Pourtour d'un terrain : ses coins et le milieu de ses côtés. */
function outline({ x, z, yaw }: Pick<Lot, 'x' | 'z' | 'yaw'>): Point[] {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return [-1, 0, 1].flatMap((a) => [0, 0.5, 1].map((b) => ({ x: x + a * PLOT.half * cos - b * PLOT.depth * sin, z: z - a * PLOT.half * sin - b * PLOT.depth * cos })));
}

/** Vrai si un terrain empiète sur un autre. */
function clash(edge: readonly Point[], q: Pick<Lot, 'x' | 'z' | 'yaw'>): boolean {
  const [sin, cos] = [Math.sin(q.yaw), Math.cos(q.yaw)];
  return edge.some(({ x, z }) => {
    const [across, inward] = [(x - q.x) * cos - (z - q.z) * sin, -(x - q.x) * sin - (z - q.z) * cos];
    return Math.abs(across) < PLOT.half - 0.2 && inward > 0 && inward < PLOT.depth;
  });
}

export class Quarter {
  private readonly grid: Grid;
  private readonly base: number;
  private readonly roads = new Map<string, Road>();
  private readonly tiles: Tile[] = [];
  /** Premier terrain de chaque pâté de maisons. */
  private readonly starts: number[] = [];
  private total = 0;
  private radius = 0;
  private readonly plans = new Map<string, Plan>();

  constructor(grid: Grid, base: number) {
    this.grid = grid;
    this.base = base;
  }

  private road(edge: Edge): Road {
    const name = nameOf(edge);
    let road = this.roads.get(name);
    if (!road) {
      const { way, i, j } = edge;
      const [a, b] = [this.grid.node(i, j), way === 'h' ? this.grid.node(i + 1, j) : this.grid.node(i, j + 1)];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const sag = this.grid.straight(edge) ? 0 : (this.draw(edge.i, edge.j, way === 'h' ? 21 : 22) - 0.5) * 9;
      const steps = sag === 0 ? 1 : Math.round(length / PACE);
      const path = Array.from({ length: steps + 1 }, (_, s) => {
        const [t, off] = [s / steps, Math.sin((Math.PI * s) / steps) * sag];
        return { x: a.x + (b.x - a.x) * t + ((b.z - a.z) / length) * off, z: a.z + (b.z - a.z) * t - ((b.x - a.x) / length) * off };
      });
      road = { name, line: new Line(path), avenue: true };
      this.roads.set(name, road);
    }
    return road;
  }

  /** Tirage toujours identique pour ce pâté de maisons. */
  private draw(i: number, j: number, salt: number): number {
    return hash(i * 5.31 + this.grid.seed, j * 9.17 + salt * 1.9, salt);
  }

  private edges(i: number, j: number): Readonly<Record<Side, Edge>> {
    return { south: { way: 'h', i, j }, east: { way: 'v', i: i + 1, j }, north: { way: 'h', i, j: j + 1 }, west: { way: 'v', i, j } };
  }

  /** Où une rue débouche sur ce côté : en face de celle d'à côté, ou bien décalée. */
  private mouth(i: number, j: number, side: Side): { edge: Edge; at: number } {
    const edge = this.edges(i, j)[side];
    const { length } = this.road(edge).line;
    const [fixed] = this.grid.cuts(edge);
    if (fixed !== undefined) return { edge, at: fixed };
    const [facing, slide] = [this.draw(edge.i, edge.j, edge.way === 'h' ? 31 : 32), this.draw(edge.i, edge.j, edge.way === 'h' ? 33 : 34)];
    if (facing < 0.45) return { edge, at: length * (0.43 + slide * 0.14) };
    const first = side === 'south' || side === 'east';
    return { edge, at: length * ((first ? 0.35 : 0.65) + (slide - 0.5) * 0.08) };
  }

  /** Une rue entre deux côtés : elle part à peu près droit, puis serpente. */
  private wind(i: number, j: number, from: Side, to: Side, amplitude: number): { path: Point[]; ends: readonly [{ edge: Edge; at: number }, { edge: Edge; at: number }] } {
    const ends = [this.mouth(i, j, from), this.mouth(i, j, to)] as const;
    const leave = ({ edge, at }: { edge: Edge; at: number }, side: Side, salt: number, distance: number): [Point, Point] => {
      const { x, z, ux, uz } = this.road(edge).line.at(at);
      const inward = side === 'south' || side === 'east' ? 1 : -1;
      const skew = (this.draw(i, j, salt) - 0.5) * 0.5;
      return [{ x, z }, { x: x + (uz * inward + ux * skew) * distance, z: z + (-ux * inward + uz * skew) * distance }];
    };
    const [[a, a2], [b, b2]] = [leave(ends[0], from, 41, 17), leave(ends[1], to, 42, 17)];
    const [dx, dz] = [b2.x - a2.x, b2.z - a2.z];
    const length = Math.hypot(dx, dz);
    const sign = this.draw(i, j, 43) < 0.5 ? -1 : 1;
    const waves = OPPOSITE[from] === to ? [[0.27, 1], [0.73, -1]] : [[0.5, 0.35]];
    const inner = waves.map(([t, k]) => ({ x: a2.x + dx * t + (dz / length) * amplitude * k * sign, z: a2.z + dz * t - (dx / length) * amplitude * k * sign }));
    return { path: curve([a, a2, ...inner, b2, b]), ends };
  }

  private patternOf(i: number, j: number): Pattern {
    const wish = this.grid.wish(i, j);
    if (wish) return wish;
    const luck = this.draw(i, j, 51);
    return luck < 0.13 ? 'hill' : luck < 0.2 ? 'park' : luck < 0.5 ? 'across' : luck < 0.78 ? 'up' : 'arc';
  }

  private tile(i: number, j: number): Tile {
    const edges = this.edges(i, j);
    const { node } = this.grid;
    const corners = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)] as const;
    const borders = Object.values(edges).map((edge) => this.road(edge));
    const pattern = this.patternOf(i, j);
    const crossings: [string, number][] = [];
    const inner: Road[] = [];
    const open = (['west', 'east', 'south', 'north'] as const).filter((side) => !this.grid.closed(i, j).includes(side));
    const add = (name: string, path: readonly Point[]): Road => {
      const road: Road = { name: `${name}${i}:${j}`, line: new Line(path), avenue: false };
      this.roads.set(road.name, road);
      inner.push(road);
      return road;
    };
    const join = (end: { edge: Edge; at: number }) => crossings.push([nameOf(end.edge), end.at]);
    if (pattern !== 'park') {
      const upright = pattern === 'up' || (pattern === 'hill' && !open.includes('west'));
      const from: Side = upright ? 'south' : 'west';
      const to: Side = pattern === 'arc' ? (this.draw(i, j, 61) < 0.5 && open.includes('south') ? 'south' : 'north') : OPPOSITE[from];
      // Assez loin des avenues pour garder une rangée de maisons de chaque côté.
      const [south, east, north, west] = depths({ corners }, corners.reduce((sum, c) => sum + c.x / 4, 0), corners.reduce((sum, c) => sum + c.z / 4, 0));
      const room = upright ? Math.min(east, west) : Math.min(south, north);
      const { path, ends } = this.wind(i, j, from, to, Math.max(3, Math.min(20, room - 36)));
      const main = add('m', path);
      ends.forEach(join);
      if (pattern !== 'hill') {
        // La ruelle part du milieu de la rue, vers un des côtés restés libres : là où elle s'en écarte le plus
        // franchement. À angle trop aigu, les deux rues n'en feraient qu'une.
        const choices = open.filter((side) => side !== from && side !== to).flatMap((side) => {
          const end = this.mouth(i, j, side);
          const target = this.road(end.edge).line.at(end.at);
          return Array.from({ length: 13 }, (_, n) => {
            const half = main.line.length * (0.36 + n * 0.0233);
            const start = main.line.at(half);
            const length = Math.hypot(target.x - start.x, target.z - start.z);
            const square = Math.abs(start.ux * (target.z - start.z) - start.uz * (target.x - start.x)) / length;
            const clear = [0.4, 0.6, 0.8, 1].every((t) => main.line.away({ x: start.x + (target.x - start.x) * t, z: start.z + (target.z - start.z) * t }) > 15);
            return { end, target, half, start, score: square + (clear ? 1 : 0) + this.draw(i, j, 62 + side.length) * 0.2 };
          });
        });
        const { end, target, half, start } = choices.reduce((best, choice) => (choice.score > best.score ? choice : best));
        const bulge = (this.draw(i, j, 64) - 0.5) * 16;
        const [dx, dz] = [target.x - start.x, target.z - start.z];
        const length = Math.hypot(dx, dz);
        add('b', curve([{ x: start.x, z: start.z }, { x: start.x + dx * 0.5 + (dz / length) * bulge, z: start.z + dz * 0.5 - (dx / length) * bulge }, { x: target.x, z: target.z }]));
        crossings.push([main.name, half]);
        join(end);
      }
    }
    const lots = this.settle([...borders, ...inner], [[borders[0], 1], [borders[1], 1], [borders[2], -1], [borders[3], -1], ...inner.flatMap((road) => [[road, 1], [road, -1]] as [Road, 1 | -1][])]);
    const size = Math.min(corners[1].x - corners[0].x, corners[0].z - corners[3].z);
    return { roads: [...borders, ...inner].map((r) => r.name), crossings, lots, block: { corners, hill: pattern === 'hill' ? size * 0.06 : 0 } };
  }

  /** Centre ancien : ses rues et ses terrains ne suivent aucun tirage. */
  private heart(center: NonNullable<Grid['center']>): Tile {
    const names = new Set<string>();
    for (const [i, j] of center.tiles) for (const edge of Object.values(this.edges(i, j))) names.add(this.road(edge).name);
    for (const [name, path] of Object.entries(center.roads)) {
      this.roads.set(name, { name, line: new Line(path), avenue: true });
      names.add(name);
    }
    const all = [...names].map((name) => this.roads.get(name)!);
    return {
      roads: [...names], block: null, lots: this.settle(all, center.plots.map(([name, side]) => [this.roads.get(name)!, side])),
      crossings: Object.entries(center.crossings).flatMap(([name, cuts]) => cuts.map((at) => [name, at] as const)),
    };
  }

  /** Aligne des terrains le long de ces rues, tant qu'ils ne touchent ni une autre rue ni un voisin. */
  private settle(roads: readonly Road[], sides: readonly (readonly [Road, 1 | -1])[]): Tile['lots'] {
    const lots: (Omit<Lot, 'index' | 'street'> & { road: string })[] = [];
    const edges: Point[][] = [];
    for (const [road, side] of sides) {
      const { line } = road;
      for (let at = 8; at <= line.length - 8;) {
        const { ux, uz } = line.at(at);
        const plot = { ...line.beside(at, side * FRONT), yaw: Math.atan2(-side * uz, side * ux) };
        const edge = outline(plot);
        const middle = { x: (edge[0].x + edge[8].x) / 2, z: (edge[0].z + edge[8].z) / 2 };
        const blocked = edge.some((p) => this.grid.reserved.some((r) => within(r, p.x, p.z, 0.8)))
          || roads.some((other) => other.line.away(middle) < KERB + 9 && edge.some((p) => other.line.away(p) < KERB + (other === road ? 0.1 : 0.4)))
          || lots.some((other, n) => Math.hypot(other.x - plot.x, other.z - plot.z) < 26 && (clash(edge, other) || clash(edges[n], plot)));
        if (blocked) {
          at += 1;
          continue;
        }
        lots.push({ ...plot, at, side, road: road.name, district: this.grid.district(plot, road.name.startsWith('h') && road.name.endsWith(':0')) });
        edges.push(edge);
        at += SLOT;
      }
    }
    return lots;
  }

  /** Dessine les pâtés de maisons d'un anneau de plus ; ceux d'avant ne bougent pas. */
  private widen(): void {
    const { grid } = this;
    if (this.radius === 0 && grid.center) this.push(this.heart(grid.center));
    const radius = this.radius + 120;
    const found: { i: number; j: number; distance: number; x: number }[] = [];
    const reach = Math.ceil(radius / DEEP) + 2;
    for (let i = Math.max(grid.columns[0], -reach); i <= Math.min(grid.columns[1], reach); i++) {
      for (let j = 0; j <= reach; j++) {
        if (grid.center?.tiles.some(([a, b]) => a === i && b === j)) continue;
        const corners = [grid.node(i, j), grid.node(i + 1, j), grid.node(i + 1, j + 1), grid.node(i, j + 1)];
        const [x, z] = [corners.reduce((sum, c) => sum + c.x / 4, 0), corners.reduce((sum, c) => sum + c.z / 4, 0)];
        const distance = Math.hypot(x - grid.heart.x, z - grid.heart.z);
        if (distance >= this.radius && distance < radius) found.push({ i, j, distance, x });
      }
    }
    for (const { i, j } of found.sort((a, b) => a.distance - b.distance || a.x - b.x)) this.push(this.tile(i, j));
    this.radius = radius;
  }

  private push(tile: Tile): void {
    this.starts.push(this.total);
    this.tiles.push(tile);
    this.total += tile.lots.length;
  }

  /** Pâté de maisons où se trouve ce terrain : son rang, du plus proche au plus lointain. */
  tileOf(lot: number): number {
    while (this.total <= lot - this.base) this.widen();
    let [low, high] = [0, this.starts.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle] <= lot - this.base) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** La ville de `count` pâtés de maisons ; `origin` : où se trouve son abscisse 0. */
  plan(count: number, origin = 0): Plan {
    const id = `${count}:${origin}`;
    let plan = this.plans.get(id);
    if (!plan) {
      while (this.tiles.length < count) this.widen();
      plan = this.trace(this.tiles.slice(0, count), origin);
      if (this.plans.size > 5) this.plans.clear();
      this.plans.set(id, plan);
    }
    return plan;
  }

  private trace(tiles: readonly Tile[], origin: number): Plan {
    const cuts = new Map<string, number[]>();
    for (const tile of tiles) for (const name of tile.roads) if (!cuts.has(name)) cuts.set(name, this.fixed(name));
    for (const tile of tiles) for (const [name, at] of tile.crossings) cuts.get(name)!.push(at);
    const plots = new Map<string, { index: number; lot: Tile['lots'][number] }[]>();
    tiles.forEach((tile, rank) => tile.lots.forEach((lot, n) => {
      const list = plots.get(lot.road);
      const entry = { index: this.base + this.starts[rank] + n, lot };
      if (list) list.push(entry);
      else plots.set(lot.road, [entry]);
    }));
    const nodes: (Point & { streets: number[] })[] = [];
    const known = new Map<string, number>();
    const nodeAt = ({ x, z }: Point): number => {
      const key = `${Math.round(x * 2)}:${Math.round(z * 2)}`;
      let node = known.get(key);
      if (node === undefined) {
        node = nodes.push({ x, z, streets: [] }) - 1;
        known.set(key, node);
      }
      return node;
    };
    const shift = (p: Point): Point => (origin === 0 ? p : { x: p.x + origin, z: p.z });
    const streets: Street[] = [];
    const lots: Lot[] = [];
    for (const [name, inner] of cuts) {
      const { line, avenue } = this.roads.get(name)!;
      const stops = [0, ...inner.sort((a, b) => a - b), line.length].filter((at, n, all) => n === 0 || at - all[n - 1] > 1);
      if (line.length - stops[stops.length - 1] > 0) stops[stops.length - 1] = line.length;
      const here = (plots.get(name) ?? []).sort((a, b) => a.lot.at - b.lot.at);
      for (let n = 1; n < stops.length; n++) {
        const [from, to, street] = [stops[n - 1], stops[n], streets.length];
        const mine = here.filter(({ lot }) => lot.at >= from && lot.at < to);
        const path = line.between(from, to).map(shift);
        const ends = [nodeAt(path[0]), nodeAt(path[path.length - 1])] as const;
        streets.push(new Street(street, path, ends, avenue, mine.map(({ index }) => index)));
        ends.forEach((node) => nodes[node].streets.push(street));
        for (const { index, lot: { road: _road, ...lot } } of mine) lots.push({ ...lot, ...shift(lot), at: lot.at - from, index, street });
      }
    }
    lots.sort((a, b) => a.index - b.index);
    const [xs, zs] = [nodes.map((n) => n.x), nodes.map((n) => n.z)];
    const sea = nodes.filter((n) => Math.abs(n.z - BOULEVARD) < 0.5).map((n) => n.x);
    return new Plan({
      streets, nodes, lots, blocks: tiles.flatMap(({ block }, rank) => (block ? [{ ...block, rank, corners: block.corners.map(shift) as unknown as Block['corners'] }] : [])),
      town: { west: xs.reduce((a, b) => Math.min(a, b)) - 8, east: xs.reduce((a, b) => Math.max(a, b)) + 8, north: zs.reduce((a, b) => Math.min(a, b)) - 24, south: BOULEVARD + KERB },
      gate: { x: this.grid.columns[1] < 0 ? Math.max(...sea) : Math.min(...sea), z: BOULEVARD },
    });
  }

  private fixed(name: string): number[] {
    const [, way, i, j] = /^([hv])(-?\d+):(\d+)$/.exec(name) ?? [];
    return way ? [...this.grid.cuts({ way: way as 'h' | 'v', i: Number(i), j: Number(j) })] : [];
  }
}

/** Point tiré au sort autour d'un croisement régulier. */
const jitter = (i: number, j: number, seed: number): Point => ({ x: (hash(i * 3.7 + seed, j * 5.9, 1) - 0.5) * 26, z: (hash(j * 4.3 + seed, i * 6.1, 2) - 0.5) * 20 });

const NEAR_ROWS = [BOULEVARD, -RING];
const depthOf = (lot: Point): number => Math.hypot(lot.x, lot.z);

/** La ville : la place et son quartier au milieu, dessinés à la main, puis les avenues tout autour. */
export const nearGrid = (reserved: readonly Rect[]): Grid => ({
  heart: { x: 0, z: 0 }, seed: 0, columns: [-Infinity, Infinity], reserved,
  node(i, j) {
    const z = NEAR_ROWS[j] ?? -RING - DEEP * (j - 1);
    if (i === 0 && j < 2) return { x: RING, z };
    const x = Math.sign(i) * (i === 0 ? 0 : CENTER + LONG * (Math.abs(i) - 1));
    const off = jitter(i, j, 0);
    return { x: x + (Math.abs(i) < 2 && j < 2 ? 0 : i === 0 ? off.x * 0.4 : off.x), z: z + (j === 0 || (Math.abs(i) < 2 && j < 2) ? 0 : off.z) };
  },
  straight: ({ way, i, j }) => (way === 'h' ? j === 0 || (j === 1 && (i === -1 || i === 0)) : j === 0 && Math.abs(i) < 2),
  cuts({ way, i, j }) {
    if (way === 'h') return i === -1 && j < 2 ? [CENTER - RING] : [];
    return j === 0 && Math.abs(i) < 2 ? [BOULEVARD - RING] : [];
  },
  center: {
    tiles: [[-1, 0], [0, 0]],
    roads: { ring: [{ x: -CENTER, z: RING }, { x: CENTER, z: RING }], west: [{ x: -RING, z: BOULEVARD }, { x: -RING, z: -RING }] },
    crossings: { ring: [CENTER - RING, CENTER + RING], west: [BOULEVARD - RING] },
    plots: [['ring', 1], ['ring', -1], ['h-1:1', -1], ['h0:1', -1], ['h-1:0', 1], ['h0:0', 1], ['v-1:0', -1], ['v1:0', 1], ['v0:0', 1], ['v0:0', -1], ['west', 1], ['west', -1]],
  },
  wish(i, j) {
    // La butte derrière la mairie ; en bord de mer, les rues descendent vers l'eau.
    if (j === 1 && (i === 0 || i === -1)) return i === 0 ? 'hill' : 'across';
    return j === 0 ? 'up' : null;
  },
  closed: (i, j) => (j === 1 && (i === 0 || i === -1) ? ['south'] : []),
  district: (lot, sea) => (sea ? 'sea' : depthOf(lot) < 105 ? 'old' : depthOf(lot) < 260 ? 'business' : 'suburb'),
});

/** L'île d'en face, depuis le bout du pont : ses abscisses sont négatives. */
export const farGrid: Grid = {
  heart: { x: 0, z: BOULEVARD }, seed: 7, columns: [-Infinity, -1], reserved: [], center: null,
  node(i, j) {
    const off = jitter(i, j, 7);
    return { x: LONG * i + (i === 0 ? -smooth(0, 1, j) * 10 : off.x), z: BOULEVARD - DEEP * j + (j === 0 ? 0 : off.z) };
  },
  straight: ({ way, j }) => way === 'h' && j === 0,
  cuts: () => [],
  wish: (i, j) => (i === -1 && j === 0 ? 'across' : null),
  closed: () => [],
  district: () => 'far',
};

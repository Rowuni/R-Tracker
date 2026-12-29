/** Recherche de chemin : une grille de cases libres ou non, et le trajet le moins coûteux entre deux points. */

export interface Point {
  x: number;
  z: number;
}

export interface NavOptions {
  west: number;
  north: number;
  width: number;
  depth: number;
  /** Côté d'une case, en mètres. */
  cell: number;
  /** Effort pour traverser ce point : 1 sur un trottoir, plus dans l'herbe, Infinity si c'est bouché. */
  cost: (x: number, z: number) => number;
}

/** Voisines d'une case : pas en x, pas en z, longueur. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1] as const;
const DZ = [0, 0, 1, -1, 1, -1, 1, -1] as const;
/** Rayon des virages, en cases. */
const BEND = 1.4;
/** Cases reliées d'un seul trait, au plus : au-delà, vérifier la ligne droite coûte trop cher. */
const SIGHT = 56;

/** File de priorité : la case la plus prometteuse d'abord. */
class Queue {
  private readonly items: number[] = [];
  private readonly ranks: number[] = [];

  get length(): number {
    return this.items.length;
  }

  clear(): void {
    this.items.length = this.ranks.length = 0;
  }

  /** Reclasse tout ce qui attend. */
  rerank(rank: (item: number) => number): void {
    const items = this.items.splice(0);
    this.ranks.length = 0;
    for (const item of items) this.push(item, rank(item));
  }

  push(item: number, rank: number): void {
    const { items, ranks } = this;
    let i = items.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (ranks[parent] <= rank) break;
      items[i] = items[parent];
      ranks[i] = ranks[parent];
      i = parent;
    }
    items[i] = item;
    ranks[i] = rank;
  }

  pop(): number {
    const { items, ranks } = this;
    const first = items[0];
    const item = items.pop()!;
    const rank = ranks.pop()!;
    if (items.length === 0) return first;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= items.length) break;
      if (child + 1 < items.length && ranks[child + 1] < ranks[child]) child++;
      if (ranks[child] >= rank) break;
      items[i] = items[child];
      ranks[i] = ranks[child];
      i = child;
    }
    items[i] = item;
    ranks[i] = rank;
    return first;
  }
}

/** Le terrain, en cases : ce que coûte chacune, calculé à la demande. */
export class NavGrid {
  readonly nx: number;
  readonly nz: number;
  /** Change dès qu'un obstacle apparaît ou disparaît. */
  version = 0;
  private readonly options: NavOptions;
  /** 0 : pas encore calculé. */
  private readonly costs: Float32Array;
  private readonly direct: Seeker;

  constructor(options: NavOptions) {
    this.options = options;
    this.nx = Math.ceil(options.width / options.cell);
    this.nz = Math.ceil(options.depth / options.cell);
    this.costs = new Float32Array(this.nx * this.nz);
    this.direct = new Seeker(this);
  }

  get cell(): number {
    return this.options.cell;
  }

  /** Un obstacle a changé : les cases seront relues. */
  refresh(): void {
    this.version++;
    this.costs.fill(0);
  }

  point(index: number): Point {
    const { west, north, cell } = this.options;
    return { x: west + ((index % this.nx) + 0.5) * cell, z: north + (Math.floor(index / this.nx) + 0.5) * cell };
  }

  costAt(i: number, j: number): number {
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return Infinity;
    const index = i + j * this.nx;
    let cost = this.costs[index];
    if (cost === 0) {
      const { west, north, cell } = this.options;
      cost = this.costs[index] = this.options.cost(west + (i + 0.5) * cell, north + (j + 0.5) * cell);
    }
    return cost;
  }

  cellOf({ x, z }: Point): [number, number] {
    const { west, north, cell } = this.options;
    return [Math.floor((x - west) / cell), Math.floor((z - north) / cell)];
  }

  /** Case libre la plus proche : une porte est souvent collée à son mur. */
  nearestFree(p: Point, reach = 6): number | null {
    const [ci, cj] = this.cellOf(p);
    let found: number | null = null;
    let nearest = Infinity;
    for (let j = cj - reach; j <= cj + reach; j++) {
      for (let i = ci - reach; i <= ci + reach; i++) {
        if (this.costAt(i, j) === Infinity) continue;
        const at = this.point(i + j * this.nx);
        const distance = Math.hypot(at.x - p.x, at.z - p.z);
        if (distance < nearest) {
          nearest = distance;
          found = i + j * this.nx;
        }
      }
    }
    return found;
  }

  /** Trajet complet, tout de suite ; null si rien n'y mène. */
  path(start: Point, goal: Point): Point[] | null {
    return this.direct.path(start, goal) ?? null;
  }
}

/**
 * Cherche à partir du but, et garde ce qu'il a appris : d'où que l'on soit ensuite, le trajet se lit
 * de proche en proche. S'écarter du chemin ne relance donc pas la recherche, elle s'étend si besoin.
 */
export class Seeker {
  private readonly grid: NavGrid;
  private best = new Float32Array(0);
  private from = new Int32Array(0);
  /** Numéro de la recherche qui a atteint la case, puis de celle qui l'a réglée. */
  private seen = new Uint32Array(0);
  private closed = new Uint32Array(0);
  private search = 0;
  private version = -1;
  private last: number | null = null;
  private toward = -1;
  private goal: Point | null = null;
  private readonly queue = new Queue();

  constructor(grid: NavGrid) {
    this.grid = grid;
  }

  /**
   * Trajet de `start` à `goal`, aux virages adoucis ; null si rien n'y mène.
   * `budget` : temps accordé, en millisecondes ; undefined : la recherche continue au prochain appel.
   */
  path(start: Point, goal: Point, budget = Infinity): Point[] | null | undefined {
    const { grid } = this;
    if (this.version !== grid.version || this.goal?.x !== goal.x || this.goal.z !== goal.z) this.begin(goal);
    const first = grid.nearestFree(start);
    if (first === null || this.last === null) return null;
    if (this.closed[first] !== this.search) {
      const found = this.extend(first, budget);
      if (!found) return found === false ? null : undefined;
    }
    return this.round([start, ...this.straighten(this.trace(first)), goal]);
  }

  private begin(goal: Point): void {
    const { grid } = this;
    const count = grid.nx * grid.nz;
    if (this.best.length !== count) {
      this.best = new Float32Array(count);
      this.from = new Int32Array(count);
      this.seen = new Uint32Array(count);
      this.closed = new Uint32Array(count);
    }
    this.version = grid.version;
    this.goal = { x: goal.x, z: goal.z };
    this.search++;
    this.toward = -1;
    this.queue.clear();
    this.last = grid.nearestFree(goal);
    if (this.last === null) return;
    this.best[this.last] = 0;
    this.from[this.last] = -1;
    this.seen[this.last] = this.search;
    this.queue.push(this.last, 0);
  }

  /** Étend la recherche jusqu'à cette case : vrai si elle est atteinte, faux si c'est impossible, undefined faute de temps. */
  private extend(target: number, budget: number): boolean | undefined {
    const { grid, queue, best, from, seen, closed, search } = this;
    const { nx } = grid;
    const [ti, tj] = [target % nx, Math.floor(target / nx)];
    const left = (index: number) => {
      const dx = Math.abs((index % nx) - ti);
      const dz = Math.abs(Math.floor(index / nx) - tj);
      return dx > dz ? dx + dz * 0.4142 : dz + dx * 0.4142;
    };
    if (this.toward !== target) {
      this.toward = target;
      queue.rerank((index) => best[index] + left(index));
    }
    const until = performance.now() + budget;
    let turns = 0;
    while (queue.length > 0) {
      if ((++turns & 63) === 0 && performance.now() > until) return undefined;
      const index = queue.pop();
      if (closed[index] === search) continue;
      closed[index] = search;
      const i = index % nx;
      const j = (index - i) / nx;
      const here = best[index];
      for (let k = 0; k < 8; k++) {
        const [ni, nj] = [i + DX[k], j + DZ[k]];
        const cost = grid.costAt(ni, nj);
        if (cost === Infinity) continue;
        // Pas de raccourci en diagonale entre deux murs.
        if (k > 3 && (grid.costAt(ni, j) === Infinity || grid.costAt(i, nj) === Infinity)) continue;
        const next = ni + nj * nx;
        if (closed[next] === search) continue;
        const total = here + cost * (k > 3 ? Math.SQRT2 : 1);
        if (seen[next] === search && best[next] <= total) continue;
        seen[next] = search;
        best[next] = total;
        from[next] = index;
        queue.push(next, total + left(next));
      }
      if (index === target) return true;
    }
    return false;
  }

  private trace(first: number): number[] {
    const cells = [];
    for (let index = first; index !== -1; index = this.from[index]) cells.push(index);
    return cells;
  }

  /** Relie en ligne droite les cases qui se voient, sans quitter le trottoir pour autant. */
  private straighten(cells: readonly number[]): Point[] {
    const { grid } = this;
    const cost = (index: number) => grid.costAt(index % grid.nx, Math.floor(index / grid.nx));
    const points = [grid.point(cells[0])];
    let at = 0;
    while (at < cells.length - 1) {
      let next = at + 1;
      let limit = Math.max(cost(cells[at]), cost(cells[next]));
      const end = Math.min(cells.length, at + SIGHT);
      for (let k = at + 2; k < end; k++) {
        limit = Math.max(limit, cost(cells[k]));
        if (!this.clear(grid.point(cells[at]), grid.point(cells[k]), limit)) break;
        next = k;
      }
      points.push(grid.point(cells[next]));
      at = next;
    }
    return points;
  }

  private clear(a: Point, b: Point, limit: number): boolean {
    const steps = Math.ceil((Math.hypot(b.x - a.x, b.z - a.z) / this.grid.cell) * 2);
    for (let k = 0; k <= steps; k++) {
      const [i, j] = this.grid.cellOf({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps });
      if (this.grid.costAt(i, j) > limit) return false;
    }
    return true;
  }

  private round(points: readonly Point[]): Point[] {
    const result = [points[0]];
    for (let k = 1; k < points.length - 1; k++) {
      const [a, b, c] = [points[k - 1], points[k], points[k + 1]];
      const [before, after] = [Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(c.x - b.x, c.z - b.z)];
      const bend = Math.min(BEND * this.grid.cell, before / 2, after / 2);
      if (bend < 0.1) {
        result.push(b);
        continue;
      }
      const enter = { x: b.x + ((a.x - b.x) * bend) / before, z: b.z + ((a.z - b.z) * bend) / before };
      const leave = { x: b.x + ((c.x - b.x) * bend) / after, z: b.z + ((c.z - b.z) * bend) / after };
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        result.push({ x: p * enter.x + q * b.x + r * leave.x, z: p * enter.z + q * b.z + r * leave.z });
      }
    }
    result.push(points[points.length - 1]);
    return result;
  }
}

export interface ScoutOptions {
  /** Côté de la zone regardée autour du trajet, puis d'une case. */
  size: number;
  cell: number;
  cost: NavOptions['cost'];
  /** Change dès qu'un obstacle apparaît ou disparaît. */
  version: () => number;
}

/** Cherche dans une fenêtre qui suit le trajet : le coût ne dépend pas de la taille de la ville. */
export class Scout {
  private readonly options: ScoutOptions;
  private grid: NavGrid | null = null;
  private seeker: Seeker | null = null;
  private corner: Point = { x: 0, z: 0 };
  private version = -1;

  constructor(options: ScoutOptions) {
    this.options = options;
  }

  private covers({ x, z }: Point): boolean {
    const { size } = this.options;
    const margin = size * 0.06;
    return x > this.corner.x + margin && x < this.corner.x + size - margin && z > this.corner.z + margin && z < this.corner.z + size - margin;
  }

  path(start: Point, goal: Point, budget?: number): Point[] | null | undefined {
    const { size, cell, cost, version } = this.options;
    if (!this.grid || this.version !== version() || !this.covers(start) || !this.covers(goal)) {
      const snap = (v: number) => Math.round((v - size / 2) / cell) * cell;
      this.corner = { x: snap((start.x + goal.x) / 2), z: snap((start.z + goal.z) / 2) };
      if (!this.covers(start) || !this.covers(goal)) return null;
      this.version = version();
      this.grid = new NavGrid({ west: this.corner.x, north: this.corner.z, width: size, depth: size, cell, cost });
      this.seeker = new Seeker(this.grid);
    }
    return this.seeker!.path(start, goal, budget);
  }
}

/** Points espacés régulièrement le long d'un trajet, avec leur direction. */
export function pace(path: readonly Point[], step: number, max = Infinity): (Point & { yaw: number })[] {
  const points: (Point & { yaw: number })[] = [];
  let carry = step;
  for (let k = 1; k < path.length && points.length < max; k++) {
    const [a, b] = [path[k - 1], path[k]];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    while (carry <= length && points.length < max) {
      points.push({ x: a.x + ((b.x - a.x) * carry) / length, z: a.z + ((b.z - a.z) * carry) / length, yaw });
      carry += step;
    }
    carry -= length;
  }
  return points;
}

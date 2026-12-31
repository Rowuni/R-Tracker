import { Scout, type Point } from '../../core/nav';
import { DECKS, QUAYS, WATER_LEVEL, within } from '../layout';
import { LEG, cut, wayThrough } from '../roads';
import { GRASS, STREET } from '../surfaces';
import type { RouteUse } from '../zone';
import type { Site } from './site';

/** Recherche de chemin : côté d'une case, et de la zone regardée. */
const [CELL, WINDOW] = [0.75, 200];
/** Assez près du but : on coupe par les trottoirs au lieu de suivre la rue. */
const SHORTCUT = 55;
/** Sur une rue, on rejoint le tracé quelques pas plus loin plutôt qu'à ses pieds. */
const JOIN = 9;
/** Autour d'un but gêné, là où l'on essaie de passer. */
const STEPS_ASIDE = [0, 1.5, -1.5, 3, -3].flatMap((dx) => [0, 1.5, -1.5].map((dz) => [dx, dz] as const)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Trouve son chemin en ville : par les rues de loin, en contournant les obstacles de près. */
export class Routes {
  private readonly site: Site;
  private readonly scouts: Readonly<Record<RouteUse, Scout>>;
  /** Trajets par les rues en cours, pour la ligne jaune et pour le flair. */
  private readonly ways = new Map<RouteUse, readonly Point[]>();

  constructor(site: Site) {
    this.site = site;
    const scout = () => new Scout({ size: WINDOW, cell: CELL, cost: (x, z) => this.effort(x, z), version: () => site.version });
    this.scouts = { line: scout(), nose: scout(), walk: scout(), drive: scout() };
  }

  /** Trottoirs et quais d'abord, puis la rue, l'herbe, et l'eau en dernier. */
  private effort(x: number, z: number): number {
    const ground = this.site.ground(x, z);
    const wet = ground < WATER_LEVEL;
    if (wet && this.site.terrain.shore(x, z) > 18) return Infinity;
    const y = wet ? WATER_LEVEL - 0.42 : ground;
    if (!this.site.colliders.free(x, y, z, 0.72)) return Infinity;
    // On garde ses distances avec les murs, sauf s'il n'y a pas d'autre passage.
    const tight = this.site.colliders.free(x, y, z, 1) ? 0 : 3;
    if (wet) return 5 + tight;
    const kind = this.site.surfaces.at(x, z);
    const paved = kind !== GRASS || QUAYS.some((r) => within(r, x, z)) || DECKS.some((r) => within(r, x, z)) || within(this.site.layout.bridge, x, z);
    return (kind === STREET ? 1.4 : paved ? 1 : 2.2) + tight;
  }

  /** Prochaine étape : le but s'il est tout près, sinon un point de la chaussée, au bout d'un tronçon de rue. */
  leg(from: Point, to: Point, use: RouteUse = 'line'): Point {
    this.ways.delete(use);
    const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
    const direct = gap(from, to);
    // L'île d'essai n'a pas de réseau de rues : on y va tout droit.
    if (this.site.layout.lab && within(this.site.layout.lab.ground, from.x, from.z)) return direct <= SHORTCUT ? to : this.openLeg(from, to);
    const driving = use === 'drive';
    if (direct <= SHORTCUT && !driving) return to;
    const way = wayThrough(this.site.layout, from, to);
    const access = gap(from, way[0]);
    if (!driving) {
      // En pleine campagne, on rejoint d'abord la rue, sauf si le but est dehors aussi.
      const goal = direct <= access + gap(way[way.length - 1], to) ? to : access > LEG ? way[0] : null;
      if (goal) return this.openLeg(from, goal);
    }
    const path = cut(way, LEG);
    this.ways.set(use, path);
    return path[path.length - 1];
  }

  /** Une étape à travers champs, à côté d'un obstacle plutôt que dedans. */
  private openLeg(from: Point, to: Point): Point {
    const far = Math.max(LEG * 0.8, Math.hypot(to.x - from.x, to.z - from.z));
    const next = { x: from.x + ((to.x - from.x) * LEG * 0.8) / far, z: from.z + ((to.z - from.z) * LEG * 0.8) / far };
    let [best, least] = [next, Infinity];
    for (const [dx, dz] of STEPS_ASIDE) {
      const effort = this.effort(next.x + dx, next.z + dz);
      if (effort >= least) continue;
      [best, least] = [{ x: next.x + dx, z: next.z + dz }, effort];
    }
    return best;
  }

  /** Trajet jusqu'à une étape : le long de la rue, ou en contournant les murs quand le but est tout près. */
  route(from: Point, to: Point, budget?: number, use: RouteUse = 'line'): Point[] | null | undefined {
    const way = this.ways.get(use);
    const end = way?.[way.length - 1];
    if (!way || end?.x !== to.x || end.z !== to.z) return this.scouts[use].path(from, to, budget);
    let nearest = 0;
    const far = (p: Point) => Math.hypot(p.x - from.x, p.z - from.z);
    way.forEach((p, i) => { if (far(p) < far(way[nearest])) nearest = i; });
    let next = nearest;
    while (next < way.length - 1 && far(way[next]) < JOIN) next++;
    const rest = way.slice(next);
    if (use === 'drive') return [from, ...rest];
    // À pied, on contourne ce qui sépare le renard de la chaussée.
    const start = this.scouts[use].path(from, rest[0], budget);
    return start && [...start, ...rest.slice(1)];
  }

}

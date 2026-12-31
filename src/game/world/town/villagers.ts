import { Actor } from '../../core/actor';
import { advance, type Job } from '../../core/job';
import type { Point } from '../../core/nav';
import { turnBetween } from '../../core/shot';
import { critter, type Species } from '../../models/characters';
import { BOULEVARD, RING, ROAD, WATER_LEVEL, type Plan } from '../layout';
import { footOf } from '../roads';
import type { Spot } from '../zone';
import type { Routes } from './routes';
import type { Site } from './site';

interface Walker {
  actor: Actor;
  /** Points de passage ; le trajet qui les relie contourne les obstacles. */
  stops: readonly Point[];
  path: readonly Point[];
  next: number;
  wait: number;
  spot: Spot;
  /** Son trajet est à refaire, dès que son quartier est bâti. */
  stale: boolean;
  /** Tombé à l'eau : il nage jusqu'à la terre ferme. */
  swimming?: boolean;
}

const CROWD: readonly Species[] = ['rabbit', 'cat', 'frog', 'bear', 'panda', 'penguin', 'rabbit', 'cat', 'bear', 'frog', 'penguin', 'bear'];
/** Autour d'un bâtiment, ce que son apparition change pour les passants. */
const AROUND = 12;
/** Un habitant ne prépare sa promenade que si le renard n'est pas trop loin. */
const NEARBY = 170;
/** Corps d'un nageur : son museau dépasse de l'eau. */
const SWIM_DEPTH = WATER_LEVEL - 0.42;
/** Il s'anime en deçà, et s'écarte d'une voiture à cette distance, en mètres. */
const [LIVELY, DODGE] = [60, 4.5];
/** Vitesse d'une promenade, en m/s. */
const STROLL = 1.7;

const face = ({ root }: Actor, { x, z }: Point, rate: number): void => {
  root.rotation.y += turnBetween(root.rotation.y, Math.atan2(x - root.position.x, z - root.position.z)) * Math.min(1, rate);
};
/** Rang du point le plus proche. */
function nearestOf(path: readonly Point[], { x, z }: Point): number {
  const away = (p: Point) => Math.hypot(p.x - x, p.z - z);
  return path.reduce((best, p, i) => (away(p) < away(path[best]) ? i : best), 0);
}

/** Les habitants : ceux qui se promènent, et ceux qui restent à leur poste. */
export class Villagers {
  private readonly site: Site;
  private readonly routes: Routes;
  private readonly walkers: Walker[] = [];
  private readonly keepers: Actor[] = [];
  private planning: Job | null = null;
  sage: Actor | null = null;

  constructor(site: Site, routes: Routes) {
    this.site = site;
    this.routes = routes;
  }

  settle(): void {
    const walk = ROAD / 2 + 1.9;
    const loop = (x0: number, x1: number, z0: number, z1: number): Point[] => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
    const { layout } = this.site;
    const { far: island, near, camp } = layout;
    /** Aller-retour sur les deux trottoirs de la rue la plus proche de ce point. */
    const stroll = (plan: Plan, x: number, z: number): Point[] => {
      const street = plan.streets[footOf(plan, { x, z }).street];
      const [from, to] = [9, street.length - 9];
      return [street.beside(from, walk), street.beside(to, walk), street.beside(to, -walk), street.beside(from, -walk)];
    };
    const tours = [
      loop(-7.5, 7.5, -16, 16), loop(-4.6, 4.6, -4.6, 4.6), loop(-28.6, 28.6, -28.6, 28.6), loop(37, 80, 80, 80.4),
      loop(-18, 20, 73, 77.6), stroll(near, 60, -RING), stroll(near, -60, -RING),
      loop(-1.5, 1.5, 32, 108), stroll(near, 60, -80), loop(-72, -44, 57.2, 66),
      stroll(island, island.gate.x - 40, BOULEVARD), loop(camp.x - 11, camp.x + 11, camp.z + 5.5, camp.z + 6.5),
    ];
    CROWD.forEach((species, i) => {
      const stops = tours[i % tours.length];
      const actor = new Actor(this.site.kit, critter(species), species, i * 1.7);
      const [start] = stops;
      actor.root.position.set(start.x, this.site.ground(start.x, start.z), start.z);
      this.site.root.add(actor.root);
      const spot: Spot = { id: `villager-${i}`, x: start.x, z: start.z, radius: 2.2, action: { type: 'talk', npc: `villager-${i}` } };
      this.site.addSpot(spot);
      this.walkers.push({ actor, stops, path: [], next: 0, wait: 0, spot, stale: true });
    });
  }

  private close({ actor, stale }: Walker, { x, z }: Point): boolean {
    return stale && Math.hypot(actor.root.position.x - x, actor.root.position.z - z) < NEARBY;
  }

  /** Relie les points de passage en contournant bâtiments, arbres et voitures. */
  *plan(walkers: readonly Walker[]): Job {
    for (const walker of walkers) {
      const { stops } = walker;
      const fresh = walker.path.length === 0;
      walker.stale = false;
      const path: Point[] = [];
      for (const [i, stop] of stops.entries()) {
        let leg = this.routes.route(stop, stops[(i + 1) % stops.length], 3, 'walk');
        while (leg === undefined) {
          yield;
          leg = this.routes.route(stop, stops[(i + 1) % stops.length], 3, 'walk');
        }
        path.push(...(leg?.slice(1, -1) ?? []));
      }
      const [start] = path;
      if (!start) continue;
      walker.path = path;
      const { position } = walker.actor.root;
      if (fresh) position.set(start.x, this.site.ground(start.x, start.z), start.z);
      // Le quartier a changé : il reprend son tour au plus près de là où il est.
      walker.next = nearestOf(path, position);
      yield;
    }
  }

  /** Trajets des habitants, pour vérifier qu'ils ne traversent rien. */
  get walks(): readonly (readonly Point[])[] {
    return this.walkers.map((w) => w.path);
  }

  /** Ceux qui restent à leur poste. */
  keep(actor: Actor): void {
    this.site.root.add(actor.root);
    this.keepers.push(actor);
  }

  /** Celui-ci attend à sa place, et se tourne vers qui lui parle. */
  post(actor: Actor, spot: Spot): void {
    this.site.root.add(actor.root);
    this.site.addSpot(spot);
    this.walkers.push({ actor, stops: [], path: [], next: 0, wait: 0, spot, stale: false });
  }

  /** Prépare les promenades de ceux qui sont près de ce point. */
  *planAround(p: Point): Job {
    yield* this.plan(this.walkers.filter((w) => this.close(w, p)));
  }

  /** Ces terrains ont changé : qui passait par là cherche un autre chemin. */
  disturb(lots: readonly Point[]): void {
    for (const walker of this.walkers) if (walker.path.some((p) => lots.some((lot) => Math.abs(p.x - lot.x) < AROUND && Math.abs(p.z - lot.z) < AROUND))) walker.stale = true;
  }

  update(dt: number, time: number, player: Point, driving: number): void {
    this.think(player);
    for (const walker of this.walkers) this.walk(walker, dt, time, player, driving);
    for (const keeper of this.keepers) keeper.update(dt, time, { speed: 0, talking: Math.hypot(keeper.root.position.x - player.x, keeper.root.position.z - player.z) < 4 });
    this.sage?.update(dt, time, { speed: 0, swimming: true });
  }

  /** Une promenade à la fois, dès que le quartier de l'habitant est bâti. */
  private think(player: Point): void {
    if (this.planning) {
      if (advance(this.planning, 3)) this.planning = null;
      return;
    }
    const walker = this.walkers.find((w) => w.stops.length > 0 && this.close(w, player) && this.site.sectors.ready(w.actor.root.position, 90));
    if (walker) this.planning = this.plan([walker]);
  }

  private walk(walker: Walker, dt: number, time: number, player: Point, driving: number): void {
    const { actor, spot } = walker;
    const p = actor.root.position;
    const near = Math.hypot(player.x - p.x, player.z - p.z);
    const wet = this.site.ground(p.x, p.z) < SWIM_DEPTH;
    this.wade(walker, wet, near);
    let speed = 0;
    if (Math.abs(driving) > 1 && near < DODGE) speed = this.dodge(actor, player, near, dt, driving);
    else if (near < 3.2 && !wet) face(actor, player, dt * 7);
    else speed = this.stroll(walker, dt);
    if (near < LIVELY) p.y += (Math.max(this.site.ground(p.x, p.z), SWIM_DEPTH) - p.y) * Math.min(1, dt * (wet ? 5 : 10));
    spot.x = p.x;
    spot.z = p.z;
    actor.root.visible = near < 220;
    // Loin, un habitant avance sans être animé.
    if (near < LIVELY) actor.update(dt, time, { speed, swimming: wet, talking: near < 2.6 && driving === 0 });
  }

  /** Il entre dans l'eau ou en sort. */
  private wade(walker: Walker, wet: boolean, near: number): void {
    if (wet === (walker.swimming ?? false)) return;
    const { path, actor: { root: { position: p } } } = walker;
    walker.swimming = wet;
    if (near < LIVELY) this.site.effects.splash(p.x, WATER_LEVEL, p.z);
    if (!wet || path.length === 0) return;
    // Il reprend sa promenade au plus près, à la nage s'il le faut.
    walker.next = nearestOf(path, p);
    walker.wait = 0;
  }

  /** Une voiture arrive : un bond de côté, toujours à temps. */
  private dodge(actor: Actor, player: Point, near: number, dt: number, driving: number): number {
    const p = actor.root.position;
    const step = Math.min(DODGE - near, dt * (6 + Math.abs(driving)));
    const away = Math.max(near, 0.1);
    const { x, z } = this.site.colliders.push(p.x + ((p.x - player.x) / away) * step, p.y, p.z + ((p.z - player.z) / away) * step, 0.3);
    p.set(x, Math.max(this.site.ground(x, z), SWIM_DEPTH) + 0.25, z);
    face(actor, player, dt * 9);
    return 4;
  }

  /** Avance vers le prochain point de sa promenade ; rend sa vitesse. */
  private stroll(walker: Walker, dt: number): number {
    const { actor, path } = walker;
    if (path.length === 0) return 0;
    walker.wait -= dt;
    if (walker.wait > 0) return 0;
    const p = actor.root.position;
    const goal = path[walker.next];
    const distance = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (distance < 0.4) {
      walker.next = (walker.next + 1) % path.length;
      walker.wait = Math.random() < 0.06 ? 1 + Math.random() * 3 : 0;
      return 0;
    }
    face(actor, goal, dt * 6);
    p.x += ((goal.x - p.x) / distance) * STROLL * dt;
    p.z += ((goal.z - p.z) / distance) * STROLL * dt;
    return STROLL;
  }
}

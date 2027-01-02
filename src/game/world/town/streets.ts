import { hash, seedOf } from '../../core/model';
import type { Point } from '../../core/nav';
import { CAMARO, RARES } from '../../models/cars';
import { headingAt } from '../buses';
import { ESPLANADE, KERB, PLAZA, ROAD, SERVICE_SITES, SLOT, doorstep, within, type Plan, type Street } from '../layout';
import { TREE_RECIPES } from '../recipes';
import type { Placed } from '../sectors';
import { SIDEWALK, STREET, crosswalks } from '../surfaces';
import type { Crew } from './crew';
import type { Parked } from './parking';
import type { Site } from './site';
import { Taken } from './taken';

/** Distance entre deux lampadaires, au moins. */
const APART = 7.5;
/** Du milieu de la rue aux arbres du trottoir. */
const EDGE = ROAD / 2 + 0.7;
/** De part et d'autre d'un arrêt, personne ne se gare : le bus passe. */
const BUS_ROOM = 22;
/** Une voiture garée sur dix, environ, n'est pas comme les autres. */
const RARE = 0.1;

/** Lampadaires du centre : la place, l'esplanade et les quais gardent les leurs, les rues s'écartent d'eux. */
function centralLamps(): Placed[] {
  const lamps: Placed[] = [];
  for (const s of [-1, 1]) for (const k of [-6, 6]) lamps.push({ x: k, z: s * (PLAZA - 0.9) }, { x: s * (PLAZA - 0.9), z: k });
  for (const x of [-1, 1]) for (const z of [-1, 1]) lamps.push({ x: x * (PLAZA - 0.9), z: z * (PLAZA - 0.9) });
  for (const s of [-1, 1]) lamps.push(...[31, 39, 47, 55].map((z) => ({ x: s * 4.9, z })), { x: s * 1.9, z: 88 }, { x: s * 1.9, z: 101 }, { x: s * 8, z: 124 }, { x: s * 8, z: 112 });
  lamps.push(...[-24, -9.5, 5, 17, 31].map((x) => ({ x, z: 78 })), ...[36, 46.5, 64.5, 81, 98].map((x) => ({ x, z: 79 })), { x: 94, z: 98 }, { x: -46.5, z: 38 }, { x: -76.4, z: 77 }, { x: -97.2, z: 78.6 });
  return lamps;
}

/** Arbres et lampadaires des trottoirs, voitures garées, et plaques de rue. */
export function buildStreets({ site, lamps, parking, plaques, offers }: Crew): void {
  // Devant une porte, un abribus ou un panneau d'affichage, rien ne gêne le passage.
  const doors = [...SERVICE_SITES.map((s) => doorstep(s.x, s.z, s.yaw, 3.5)), ...site.stops, ...offers.boards];
  const clear = clearing(site, doors, plaques.reserve(doors));
  const posts = centralLamps();
  const day = seedOf(site.day) % 1000;
  for (const plan of site.plans) {
    for (const street of plan.streets) {
      const crossings = street.avenue ? crosswalks(plan, street) : [];
      for (const side of [1, -1] as const) posts.push(...lineSidewalk(site, street, side, crossings, clear));
      for (const car of carsAlong(site, plan, street, crossings, day)) parking.park(car);
    }
  }
  // Deux lampadaires ne se touchent jamais : le premier planté reste.
  const planted = new Taken();
  lamps.light(posts.filter(({ x, z }) => {
    if (planted.hits(x, z, 0)) return false;
    planted.add(x, z, APART);
    return true;
  }).map((l) => ({ ...l, y: site.ground(l.x, l.z) })));
}

/** Vrai si l'on peut planter là : sur un trottoir, loin d'un carrefour, d'une porte et d'une plaque de rue. */
function clearing({ surfaces, stops }: Site, doors: readonly Point[], plates: Taken): (p: Point) => boolean {
  /** D'où l'on regarde le bus arriver, et ce qu'il y a entre les deux. */
  const filmed = stops.flatMap((stop) => [4.5, 8].map((along) => {
    const p = doorstep(stop.x, stop.z, stop.yaw, 0.5);
    const heading = headingAt(stop);
    return { x: p.x + Math.sin(heading) * along, z: p.z + Math.cos(heading) * along };
  }));
  const near = (list: readonly Point[], { x, z }: Point, reach: number) => list.some((p) => Math.hypot(p.x - x, p.z - z) < reach);
  return (p) => surfaces.at(p.x, p.z) === SIDEWALK && surfaces.at(p.x, p.z, 0.55) !== STREET && !within(ESPLANADE, p.x, p.z, 1) && !plates.hits(p.x, p.z, 0) && !near(filmed, p, 3.5) && !near(doors, p, 4.5);
}

/** Un arbre, un lampadaire, un arbre… le long d'un trottoir ; rend la place des lampadaires. */
function lineSidewalk(site: Site, street: Street, side: 1 | -1, crossings: readonly number[], clear: (p: Point) => boolean): Placed[] {
  const posts: Placed[] = [];
  const gates = site.doorsOf(street, side);
  let last = -Infinity;
  let rank = side === 1 ? 0 : 1;
  for (let at = 9; at < street.length - 9; at += 1) {
    if (at - last < SLOT - 1.5 || gates.some((door) => Math.abs(door - at) < 4.4) || crossings.some((c) => Math.abs(c - at) < 3.5)) continue;
    const p = street.beside(at, side * EDGE);
    if (!clear(p)) continue;
    last = at;
    rank++;
    if (rank % 2 === 0) {
      posts.push(p);
      continue;
    }
    // L'essence est celle du pâté de maisons d'à côté.
    const garden = street.beside(at, side * (KERB + 6));
    site.sow(TREE_RECIPES[site.grove(garden.x, garden.z)], [{ ...p, y: site.ground(p.x, p.z), yaw: hash(p.x, p.z) * 6, scale: 0.62 + hash(p.z, p.x) * 0.16 }]);
  }
  return posts;
}

/** Voitures garées le long d'une rue ; `day` change les modèles rares d'un jour à l'autre. */
function* carsAlong(site: Site, plan: Plan, street: Street, crossings: readonly number[], day: number): Generator<Parked> {
  // Tiré de l'endroit, et non du numéro de la rue : rien ne change quand la ville grandit.
  const origin = plan === site.layout.far ? plan.gate.x : 0;
  const [mx, mz] = [street.middle.x - origin, street.middle.z];
  for (let at = 16; at < street.length - 16; at += SLOT) {
    if (hash(mx + at, mz, 2) > 0.36 || crossings.some((c) => Math.abs(c - at) < 6)) continue;
    // Une seule voiture à cette hauteur de la rue : il reste toujours une file libre.
    const side = hash(mz, mx + at * 3) < 0.5 ? -1 : 1;
    const middle = street.beside(at, 0);
    if (site.stops.some((stop) => Math.hypot(stop.x - middle.x, stop.z - middle.z) < BUS_ROOM)) continue;
    const { ux, uz } = street.at(at);
    const luck = hash(mx + at, mz, day) / RARE;
    const kind = luck < 1 ? RARES[Math.floor(luck * RARES.length)] : Math.floor(hash(mz + at, mx) * CAMARO);
    // On roule à droite : à gauche de la rue, la voiture revient vers nous.
    yield { ...street.beside(at, side * 2.4), yaw: Math.atan2(-side * ux, -side * uz), kind };
  }
}

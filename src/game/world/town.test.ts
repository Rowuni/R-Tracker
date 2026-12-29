import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENT_GROUPS } from '@/lib/achievements';
import type { Company } from '../companies';
import { BODY, type Colliders } from '../core/colliders';
import { Effects } from '../core/effects';
import { finish } from '../core/job';
import { Kit } from '../core/kit';
import { INDUSTRIES } from '../industries';
import { pace, type Point } from '../core/nav';
import { CAMARO } from '../models/cars';
import { TROPHY_ICONS, showcase, slotOf } from '../models/showcase';
import { PORT_STOP, SERVICE_SITES, FAR_LOTS, createLayout, doorstep } from './layout';
import { Room, type RoomData } from './room';
import { STREET, Surfaces } from './surfaces';
import { createTerrain } from './terrain';
import { Town } from './town';

/** Le halo des lampadaires se dessine sur un canevas, absent ici. */
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true });

/** Fonce tout droit, puis dit si une partie du renard est entrée dans quelque chose. */
function charge(colliders: Colliders, from: Point, heading: number, ground: (x: number, z: number) => number = () => 0): boolean {
  let { x, z } = colliders.pushBody(from.x, ground(from.x, from.z), from.z, heading);
  for (let i = 0; i < 90; i++) {
    ({ x, z } = colliders.advance({ x, z }, ground(x, z), { x: x + Math.sin(heading) * 0.16, z: z + Math.cos(heading) * 0.16 }, heading));
    if (BODY.some(({ ahead, radius }) => !colliders.free(x + Math.sin(heading) * ahead, ground(x, z), z + Math.cos(heading) * ahead, radius * 0.75))) return true;
  }
  return false;
}
const HEADINGS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6 + 0.1);

/** Bâtir la ville prend quelques secondes, plus encore quand la couverture est mesurée. */
const SLOW = 60_000;

describe('ville', { timeout: SLOW }, () => {
  let town: Town;
  const place = { key: 'paris 15', label: 'Paris 15e', city: 'paris' };
  /** Tous les secteurs, puis des entreprises ordinaires. */
  const companies = Array.from({ length: 24 }, (_, i): Company => ({ key: `c${i}`, name: `Entreprise ${i}`, applications: [], rejected: [], abandoned: [], phase: 'sent', silent: i === 5, tone: 'blue', status: 'applied', industry: INDUSTRIES[i] ?? null, place }));
  /** Les quatre dernières habitent l'île d'en face. */
  const lots: Record<string, number> = Object.fromEntries(companies.map((c, i) => [c.key, i < 20 ? i * 4 : FAR_LOTS + i - 20]));
  const layout = createLayout([4, 1]);
  const surfaces = new Surfaces(layout);
  const homes = Object.values(lots).map((index) => layout.lots.find((lot) => lot.index === index)!);
  const square = { x: 0, z: 13 };
  /** L'autre île, bâtie à part : la ville ne dresse que ce qui entoure le renard. */
  const island = doorstep(homes[20].x, homes[20].z, homes[20].yaw, 3);

  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    town = new Town(new Kit(), layout, createTerrain(layout), new Effects());
    town.setCompanies(companies, lots, false);
    finish(town.build());
    for (const point of [island, { x: (island.x + square.x) / 2, z: 30 }, square]) finish(town.raise(point));
  }, SLOW);
  afterAll(() => vi.unstubAllGlobals());

  /** Points du trajet où l'on toucherait quelque chose. */
  const bumps = (path: readonly Point[], radius: number) => pace(path, 0.25).filter(({ x, z }) => !town.colliders.free(x, town.ground(x, z), z, radius));

  it('laisse les habitants se promener sans rien traverser', () => {
    expect(town.walks.length).toBeGreaterThan(5);
    for (const walk of town.walks) expect(bumps([...walk, walk[0]], 0.3)).toEqual([]);
  });

  it('mène de la place à chaque lieu et à chaque entreprise en contournant les murs', () => {
    const doors = [...SERVICE_SITES, ...homes].map((s) => doorstep(s.x, s.z, s.yaw, 3));
    for (const goal of [...doors, PORT_STOP]) {
      let from: Point = square;
      // Les longs trajets se font par étapes, au milieu des rues.
      for (let step = 0; Math.hypot(goal.x - from.x, goal.z - from.z) > 2.5; step++) {
        expect(step, `vers ${goal.x} ; ${goal.z}`).toBeLessThan(20);
        const path = town.route(from, town.leg(from, goal));
        expect(path, `vers ${goal.x} ; ${goal.z}, depuis ${from.x} ; ${from.z}`).toBeTruthy();
        expect(bumps(path!, 0.3)).toEqual([]);
        from = path!.at(-1)!;
      }
    }
  });

  it('suit la chaussée en voiture, jusque devant l’entreprise', () => {
    for (const home of homes.slice(10, 20)) {
      const door = doorstep(home.x, home.z, home.yaw, 3);
      const stop = town.kerb(door);
      let from: Point = { x: 26, z: 40 };
      for (let step = 0; Math.hypot(stop.x - from.x, stop.z - from.z) > 1.5; step++) {
        expect(step).toBeLessThan(12);
        const path: Point[] = town.route(from, town.leg(from, stop, 'drive'), undefined, 'drive')!;
        const off = pace(path, 1).slice(3).filter((p) => surfaces.at(p.x, p.z) !== STREET);
        expect(off).toEqual([]);
        from = path.at(-1)!;
      }
      expect(Math.hypot(stop.x - door.x, stop.z - door.z)).toBeLessThan(9);
    }
  });

  it('pose chaque entreprise de plain-pied avec son trottoir, et nomme sa rue', () => {
    for (const home of homes) {
      const step = doorstep(home.x, home.z, home.yaw, 1.5);
      const spot = town.spots.find((s) => s.id === `lot-${home.index}`);
      if (spot) expect(Math.abs(spot.y! - town.ground(step.x, step.z))).toBeLessThan(0.35);
      const road = doorstep(home.x, home.z, home.yaw, 7.5);
      expect(town.streetAt(road.x, road.z)).toBe('Rue Paris 15e');
    }
    expect(town.streetAt(0, 0)).toBeNull();
  });

  it('laisse de la place entre deux lampadaires', () => {
    const lamps = town.lamps;
    expect(lamps.length).toBeGreaterThan(80);
    const close = lamps.filter((a, i) => lamps.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.z - b.z) < 7));
    expect(close).toEqual([]);
  });

  it('plante une plaque dégagée à l’entrée des rues, jamais deux côte à côte', () => {
    const plates = town.signposts;
    expect(plates.length).toBeGreaterThan(25);
    const crowded = plates.filter((p) => plates.some((q) => q !== p && Math.hypot(p.x - q.x, p.z - q.z) < 12) || town.lamps.some((lamp) => Math.hypot(lamp.x - p.x, lamp.z - p.z) < 4.9));
    expect(crowded).toEqual([]);
    for (const p of plates) expect(town.colliders.free(p.x, town.ground(p.x, p.z), p.z, 0.6), `${p.x} ; ${p.z}`).toBe(true);
  });

  it('laisse libre l’allée qui va de la place à la mer', () => {
    for (let z = 5; z < 60; z += 0.5) for (const x of [-3, -1.5, 0, 1.5, 3]) expect(town.colliders.free(x, town.ground(x, z), z, 0.3), `${x} ; ${z}`).toBe(true);
  });

  it('arrête le renard contre chaque façade, sous tous les angles', () => {
    const ground = (x: number, z: number) => town.ground(x, z);
    const through = [...SERVICE_SITES, ...homes].flatMap((site) => {
      const door = doorstep(site.x, site.z, site.yaw, 3);
      return HEADINGS.filter((heading) => charge(town.colliders, door, heading, ground)).map((heading) => `${site.x} ; ${site.z} ; ${heading.toFixed(1)}`);
    });
    expect(through).toEqual([]);
  });

  it('ne bâtit que les alentours : une ville immense ne coûte pas plus cher', () => {
    const far = town.layout.lots.filter((lot) => Math.hypot(lot.x - square.x, lot.z - square.z) < 100);
    expect(far.every((lot) => town.sectors.ready(lot, 1))).toBe(true);
    expect(town.sectors.ready({ x: 3000, z: -3000 }, 1)).toBe(false);
  });

  it('prête une voiture garée, puis la reprend là où on la laisse', () => {
    const id = town.park({ x: 0, z: 10, yaw: 0, kind: CAMARO }, true);
    expect(town.spots.some((s) => s.action.type === 'drive' && s.action.car === id)).toBe(true);
    expect(town.colliders.free(0, 0, 10, 0.4)).toBe(false);
    expect(town.unpark(id)).toMatchObject({ kind: CAMARO, x: 0, z: 10 });
    expect(town.colliders.free(0, 0, 10, 0.4)).toBe(true);
    expect(town.unpark(id)).toBeNull();
  });

  it('laisse une voiture coucher un buisson, qui repousse une fois la place libre', () => {
    const bush = town.colliders.around(0, 0, 90).find((box) => box.crush)!;
    const { x, z } = bush;
    const y = town.ground(x, z) - bush.top > -0.1 ? bush.top - 0.6 : town.ground(x, z);
    const blocked = () => town.colliders.near(x, z).some((box) => box.crush && Math.hypot(box.x - x, box.z - z) < 0.01);
    /** Laisse passer du temps, quelqu'un se tenant à cette distance. */
    const wait = (seconds: number, away: number) => { for (let t = 0; t < seconds; t += 0.1) town.sectors.regrow(0.1, () => away > 2); };
    expect(town.trample(x, y, z, 0.9)).toBeGreaterThan(0);
    expect(blocked()).toBe(false);
    wait(20, 0);
    expect(blocked()).toBe(false);
    wait(4, 10);
    expect(blocked()).toBe(true);
  });

  it('couche une fleur de la place sur les pavés, pas dessous', () => {
    const flower = [...town.sectors.standings()].find(({ item }) => item.recipe.soft && Math.abs(item.x) < 15 && Math.abs(item.z) < 15)!;
    const { x, z } = flower.item;
    const matrix = () => { const { pool, sector, index } = flower.copy; return pool.matrixOf(sector, index); };
    expect(matrix()[13]).toBeLessThan(town.height(x, z));
    expect(town.trample(x, town.ground(x, z), z, 0.9)).toBeGreaterThan(0);
    town.sectors.regrow(0.2, () => false);
    expect(matrix()[5]).toBeLessThan(0.2);
    expect(matrix()[13]).toBeCloseTo(town.height(x, z));
    for (let t = 0; t < 14; t += 0.1) town.sectors.regrow(0.1, () => true);
    expect(matrix()[13]).toBeCloseTo(flower.item.y ?? 0);
  });

  it('met de la verdure sur les terrains libres, jusqu’à ce qu’une entreprise arrive', () => {
    const free = layout.lots.filter((lot) => !Object.values(lots).includes(lot.index) && town.sectors.ready(lot, 1));
    const signs = town.spots.filter((s) => s.action.type === 'plot');
    expect(signs.length).toBeGreaterThan(0);
    expect(signs.length).toBeLessThan(free.length);
    const [lot] = free.filter(({ index }) => signs.some((s) => s.id === `lot-${index}`));
    const newcomer: Company = { ...companies[0], key: 'verdure', name: 'Verdure' };
    town.setCompanies([...companies, newcomer], { ...lots, verdure: lot.index }, false);
    expect(town.spots.find((s) => s.id === `lot-${lot.index}`)?.action.type).toBe('enter');
    town.setCompanies(companies, lots, false);
    expect(town.spots.find((s) => s.id === `lot-${lot.index}`)?.action.type).toBe('plot');
  });

  it('n’annonce que les entreprises nouvelles', () => {
    const more: Company = { ...companies[0], key: 'nouvelle', name: 'Nouvelle' };
    const addresses = { ...lots, nouvelle: 2 };
    expect(town.setCompanies([...companies, more], addresses, true)).toEqual(['nouvelle']);
    expect(town.setCompanies([...companies, more], addresses, true)).toEqual([]);
  });
});

describe('pièces', { timeout: SLOW }, () => {
  const data: RoomData = { columns: [], triage: 2, ready: 1, reminders: 0, funnel: [5, 3, 2, 1, 0], trophies: [], colorOf: () => 0xffffff };

  it.each(SERVICE_SITES.map((s) => s.id))('%s : les meubles et les murs arrêtent le renard, et chaque poste est accessible', (service) => {
    const room = new Room(new Kit(), { service }, data);
    expect(HEADINGS.filter((heading) => charge(room.colliders, room.entrance, heading))).toEqual([]);
    for (const spot of room.spots) {
      const path = room.route(room.entrance, spot);
      expect(path, spot.id).not.toBeNull();
      const end = path!.at(-2) ?? room.entrance;
      expect(Math.hypot(end.x - spot.x, end.z - spot.z), spot.id).toBeLessThan(spot.radius);
    }
  });
});

describe('vitrine', () => {
  const ids = ACHIEVEMENT_GROUPS.flatMap((g) => g.ids);

  it('réserve une case et un dessin à chaque succès', () => {
    const slots = ids.map((id) => slotOf(id));
    expect(slots).not.toContain(null);
    expect(new Set(slots.map((s) => `${s!.x}:${s!.y}`)).size).toBe(ids.length);
    expect(Object.keys(TROPHY_ICONS).sort()).toEqual([...ids].sort());
    expect(slotOf('inconnu')).toBeNull();
  });

  it('se colore à mesure de l’avancement', () => {
    const colors = (ratio: number) => showcase([{ id: 'sent-10', ratio }]).cabinet.filter((p) => p.color === 0x755a48).length;
    expect(colors(0)).toBeGreaterThan(colors(0.5));
    expect(colors(0.5)).toBeGreaterThan(colors(1));
    expect(colors(1)).toBe(0);
  });
});

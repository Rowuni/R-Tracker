import { Vector3, type Matrix4 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENT_GROUPS } from '@/lib/achievements';
import type { Company } from '../companies';
import { BODY, type Colliders } from '../core/colliders';
import { Effects } from '../core/effects';
import { finish } from '../core/job';
import { Kit } from '../core/kit';
import { pace, type Point } from '../core/nav';
import { INDUSTRIES } from '../industries';
import { thresholdOf } from '../models/building-finish';
import { companyBuilding } from '../models/buildings';
import { BIKES, CAMARO } from '../models/cars';
import { TROPHY_ICONS, showcase, slotOf } from '../models/showcase';
import { GARAGE_BAY, GARAGE_STOP } from './hub/home';
import { HOME_GROUNDS, HOME_LANE, PORT_STOP, SERVICE_SITES, FAR_LOTS, WATER_LEVEL, createLayout, doorstep } from './layout';
import { HYDRANGEA_RECIPE } from './recipes';
import { Room, type RoomData } from './room';
import { SECTOR } from './sectors';
import { STREET, Surfaces } from './surfaces';
import { createTerrain, sandy } from './terrain';
import { Town } from './town';
import { wild } from './town/countryside';
import { CARPET_DEPTH } from './town/facade';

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

  it('ne fait pousser ni arbre ni buisson dans le sable', () => {
    const plants = Array.from({ length: 8 }, (_, i) => wild(town['site'], (i - 4) * SECTOR, SECTOR)).flat().filter(({ x, z }) => sandy(town['site'].terrain, x, z));
    expect(plants.length).toBeGreaterThan(0);
    expect(plants.filter(({ recipe }) => /^(tree|bush)/.test(recipe.key))).toEqual([]);
  });

  it('laisse les habitants se promener sans rien traverser', () => {
    expect(town.crew.villagers.walks.length).toBeGreaterThan(5);
    for (const walk of town.crew.villagers.walks) expect(bumps([...walk, walk[0]], 0.3)).toEqual([]);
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
    const lamps = town.crew.lamps.all;
    expect(lamps.length).toBeGreaterThan(80);
    const close = lamps.filter((a, i) => lamps.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.z - b.z) < 7));
    expect(close).toEqual([]);
  });

  it('plante une plaque dégagée à l’entrée des rues, jamais deux côte à côte', () => {
    const plates = town.crew.plaques.posts;
    expect(plates.length).toBeGreaterThan(25);
    const crowded = plates.filter((p) => plates.some((q) => q !== p && Math.hypot(p.x - q.x, p.z - q.z) < 12) || town.crew.lamps.all.some((lamp) => Math.hypot(lamp.x - p.x, lamp.z - p.z) < 4.9));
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

  it('garde un véhicule au garage, et laisse la place de s’arrêter devant', () => {
    const bay = () => town.colliders.free(GARAGE_BAY.x, 0, GARAGE_BAY.z, 0.4);
    expect(bay()).toBe(true);
    expect(town.garageSpot(true).action).toEqual({ type: 'garage', riding: true, stored: false });
    town.setGarage(CAMARO);
    expect(town.crew.parking.stored).toBe(CAMARO);
    expect(bay()).toBe(false);
    expect(town.colliders.free(GARAGE_STOP.x, 0, GARAGE_STOP.z, 1.1)).toBe(true);
    expect(town.garageSpot(false)).toBe(town.garageSpot(false));
    expect(town.garageSpot(false).action).toEqual({ type: 'garage', riding: false, stored: true });
    town.setGarage(null);
    expect(bay()).toBe(true);
  });

  it('pose le tapis d’une entreprise après la dalle et le seuil, même dans une rue en pente', () => {
    const wide = createLayout([12, 1]);
    const built = new Town(new Kit(), wide, createTerrain(wide), new Effects());
    let steepest = 0;
    for (const lot of wide.near.lots) {
      const building = companyBuilding({ seed: lot.index, size: 2, silent: false, district: lot.district, industry: INDUSTRIES[lot.index % INDUSTRIES.length], brand: null });
      const matrix: Matrix4 = built['lots']['carpetAt'](lot, building);
      steepest = Math.max(steepest, Math.hypot(...built['site'].slopeAt(lot.x, lot.z)));
      for (const across of [-1.25, 0, 1.25]) for (const y of [-0.25, 0.15]) {
        const p = new Vector3(across, y, -CARPET_DEPTH / 2).applyMatrix4(matrix);
        const ahead = (p.x - lot.x) * Math.sin(lot.yaw) + (p.z - lot.z) * Math.cos(lot.yaw);
        expect(ahead, `terrain ${lot.index}`).toBeGreaterThan(Math.max(1, thresholdOf(building)));
      }
    }
    expect(steepest).toBeGreaterThan(0.2);
  });

  it('met la maison à l’écart des entreprises, au sec, avec un accès depuis le boulevard et un ponton', () => {
    const { x, z, w, d } = HOME_GROUNDS;
    const nearest = Math.min(...layout.lots.map((lot) => Math.hypot(Math.max(0, Math.abs(lot.x - x) - w / 2), Math.max(0, Math.abs(lot.z - z) - d / 2))));
    expect(nearest).toBeGreaterThan(25);
    for (let dx = -w / 2; dx <= w / 2; dx += 1.5) for (let dz = -d / 2; dz <= d / 2; dz += 1.5) expect(town.height(x + dx, z + dz), `${dx} ; ${dz}`).toBeCloseTo(0);
    for (let along = HOME_LANE.z - HOME_LANE.d / 2; along < z - d / 2 + 4; along += 0.5) expect(town.colliders.free(HOME_LANE.x, town.ground(HOME_LANE.x, along), along, 1), `${along}`).toBe(true);
    for (let along = z + d / 2 - 2; along < 123; along += 0.5) expect(town.colliders.free(x + 0.5, town.ground(x + 0.5, along), along, 0.4), `${along}`).toBe(true);
    expect(town.ground(x + 0.5, 122)).toBeGreaterThan(WATER_LEVEL + 0.5);
  });

  it('laisse de la place devant chaque arrêt de bus, où l’on peut attendre', () => {
    for (const stop of town.stops) {
      const spot = town.spots.find((s) => s.id === `bus-${stop.id}`);
      expect(spot?.action).toEqual({ type: 'bus', stop: stop.id });
      expect(town.colliders.free(spot!.x, town.ground(spot!.x, spot!.z), spot!.z, 0.3), stop.id).toBe(true);
    }
  });

  it('fait nager un habitant poussé à l’eau, qui remonte tout seul', () => {
    type Swimmer = { actor: { root: { position: { x: number; y: number; z: number; set: (x: number, y: number, z: number) => void } } }; path: readonly Point[]; swimming?: boolean };
    const walker = (town.crew.villagers as unknown as { walkers: Swimmer[] }).walkers.find((w) => w.path.some((p) => p.z > 90))!;
    const { position } = walker.actor.root;
    position.set(3.6, 0, 98);
    const [nobody, step] = [{ x: 300, z: -300 }, 1 / 30];
    const update = (i: number) => (town.crew.villagers as unknown as { walk: (w: Swimmer, dt: number, time: number, player: Point, driving: number) => void }).walk(walker, step, i * step, nobody, 0);
    update(0);
    expect(walker.swimming).toBe(true);
    // Il flotte, au lieu de couler hors de vue.
    expect(position.y).toBeGreaterThan(WATER_LEVEL - 1);
    for (let i = 1; i < 60 / step && walker.swimming; i++) update(i);
    expect(walker.swimming).toBe(false);
    expect(position.y).toBeGreaterThan(WATER_LEVEL);
  });

  it('attache des vélos en ville : on les enfourche, on ne prend pas leur volant', () => {
    const bikes = town.spots.filter((s) => s.action.type === 'drive' && s.action.bike);
    expect(bikes.length).toBeGreaterThan(3);
    const id = town.park({ x: 0, z: 7, yaw: 0, kind: BIKES[0] }, true);
    expect(town.spots.find((s) => s.id === id)?.action).toMatchObject({ type: 'drive', bike: true });
    town.unpark(id);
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

  it('couche une fleur plantée sous un trottoir sur les pavés, pas dessous', () => {
    const item = { recipe: HYDRANGEA_RECIPE, x: [...Array(40).keys()].map((i) => i - 45).find((px) => town.height(px, 18.5) > 0.05)!, z: 18.5, y: 0 };
    town.sectors.plan(item);
    town.sectors.settle(item);
    const flower = [...town.sectors['built'].values()].flatMap(({ standing }) => standing).find((standing) => standing.item === item)!;
    const { x, z } = flower.item;
    const matrix = () => { const { pool, sector, index } = flower.copy; return pool['cells'].get(sector)!.matrices.slice(index * 16, (index + 1) * 16); };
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

describe('pont fermé', { timeout: SLOW }, () => {
  const layout = createLayout();
  const { bridge } = layout;
  let town: Town;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    town = new Town(new Kit(), layout, createTerrain(layout), new Effects(), '2026-12-30', false);
    finish(town.build());
    town.hideGrapes([]);
    town.hideDucklings([]);
  }, SLOW);
  afterAll(() => vi.unstubAllGlobals());

  /** Traverse le pont vers l'ouest ; rend l'endroit où l'on s'arrête. */
  const cross = (z: number, y: number) => {
    let p = { x: bridge.x + bridge.w / 2 + 3, z };
    for (let i = 0; i < 80; i++) p = town.colliders.advance(p, y, { x: p.x - 0.16, z: p.z }, -Math.PI / 2);
    return p.x;
  };

  it('arrête le renard, même en sautant, et l’explique', () => {
    for (const z of [-4, -1.5, 0, 2, 4]) for (const y of [0.1, 1.8]) expect(cross(bridge.z + z, y), `${z} ; ${y}`).toBeGreaterThan(bridge.x + bridge.w / 2 - 3);
    expect(town.spots.some((s) => s.action.type === 'bridge')).toBe(true);
  });

  it('garde en ville tout ce qu’il y a à trouver', () => {
    expect(town.hidden).toHaveLength(20);
    expect(town.hidden.filter((find) => find.x < bridge.x)).toEqual([]);
    const spots = town.hidden.map(({ x, z }) => `${x.toFixed(1)} ; ${z.toFixed(1)}`);
    expect(new Set(spots).size).toBe(20);
    for (const { x, z } of town.hidden) expect(town.height(x, z), `${x} ; ${z}`).toBeGreaterThan(-4);
  });

  it('s’ouvre, puis ne retient plus personne', () => {
    town.setBridge(true, true);
    expect(cross(bridge.z, 0.1)).toBeLessThan(bridge.x + bridge.w / 2 - 6);
    expect(town.spots.some((s) => s.action.type === 'bridge')).toBe(false);
  });
});

describe('lacs', { timeout: SLOW }, () => {
  const layout = createLayout([30, 8]);
  const terrain = createTerrain(layout);
  const lakes = [layout.near, layout.far].flatMap((plan) => plan.blocks.flatMap((block) => terrain.basin(block) ?? []));

  it('remplissent les grandes cours, avec un îlot au milieu des plus vastes', () => {
    expect(lakes.length).toBeGreaterThan(8);
    for (const { x, z, reach, island } of lakes) {
      const middle = island ? reach * 0.6 : 0;
      expect(terrain.height(x + middle, z), `${x} ; ${z}`).toBeLessThan(WATER_LEVEL);
      if (island) expect(terrain.height(x, z)).toBeGreaterThan(0);
    }
  });

  it('ne mouillent ni les rues, ni les maisons', () => {
    for (const lot of layout.lots) {
      for (const [across, back] of [[-6, -1], [6, -1], [-6, -10], [6, -10]]) {
        const p = doorstep(lot.x, lot.z, lot.yaw, back);
        expect(terrain.lake(p.x + across * Math.cos(lot.yaw), p.z - across * Math.sin(lot.yaw))).toBeLessThan(-2);
      }
    }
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

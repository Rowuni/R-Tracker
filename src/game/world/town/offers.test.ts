import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Effects } from '../../core/effects';
import { finish } from '../../core/job';
import { Kit } from '../../core/kit';
import type { Point } from '../../core/nav';
import { HIDDEN, WIND } from '../../offers';
import { SERVICE_SITES, WATER_LEVEL, createLayout, doorstep } from '../layout';
import { SIDEWALK } from '../surfaces';
import { createTerrain } from '../terrain';
import { Town } from '../town';

const SLOW = 60_000;
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true });
const ids = Array.from({ length: 40 }, (_, i) => `o${i}`);
const HOME: Point = { x: 0, z: 13 };

describe('offres à trouver en ville', { timeout: SLOW }, () => {
  const layout = createLayout([4, 1]);
  const effects = new Effects();
  const kit = new Kit();
  let town: Town;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    town = new Town(kit, layout, createTerrain(layout), effects, '2026-12-31');
    finish(town.build());
    finish(town.raise(HOME));
  }, SLOW);
  afterAll(() => vi.unstubAllGlobals());

  const offers = () => town.crew.offers;
  const spotOf = (id: string) => town.spots.find((spot) => spot.id === `offer-${id}`);
  /** Laisse passer ces secondes, à cette obscurité. */
  const live = (seconds: number, night: number) => {
    kit.night.value = night;
    for (let t = 0; t < seconds; t += 0.05) offers().update(0.05, t, HOME);
  };

  it('dresse les panneaux sur les trottoirs, loin des portes, des arrêts et les uns des autres', () => {
    const { boards } = offers();
    expect(boards.length).toBeGreaterThanOrEqual(6);
    const doors = [...SERVICE_SITES.map((s) => doorstep(s.x, s.z, s.yaw, 3)), ...town.stops, ...layout.lots.map((lot) => doorstep(lot.x, lot.z, lot.yaw, 1))];
    for (const board of boards) {
      expect(town.crew.site.surfaces.at(board.x, board.z)).toBe(SIDEWALK);
      expect(Math.min(...doors.map((door) => Math.hypot(door.x - board.x, door.z - board.z)))).toBeGreaterThan(3);
      expect(boards.filter((other) => Math.hypot(other.x - board.x, other.z - board.z) < 30)).toEqual([board]);
      expect(town.crew.lamps.all.every((lamp) => Math.hypot(lamp.x - board.x, lamp.z - board.z) > 3)).toBe(true);
    }
  });

  it('cache des offres de chaque sorte, au sec, que l’on peut lire et flairer', () => {
    offers().set(ids, HOME);
    const { list } = offers();
    expect(list).toHaveLength(HIDDEN);
    expect(new Set(list.map(({ kind }) => kind))).toEqual(new Set(['poster', 'scroll', 'bottle']));
    for (const { id, kind, x, z } of list) {
      expect(town.ground(x, z)).toBeGreaterThan(WATER_LEVEL);
      expect(spotOf(id)?.action).toEqual({ type: 'offer', id, kind });
      expect(town.nearestFind(x, z)).toMatchObject({ x, z });
    }
  });

  it('retire une offre triée, et en cache une autre', () => {
    offers().set(ids, HOME);
    const [first, ...others] = offers().list;
    offers().set(ids.filter((id) => id !== first.id), HOME);
    expect(spotOf(first.id)).toBeUndefined();
    expect(offers().list).toHaveLength(HIDDEN);
    expect(offers().list).toEqual(expect.arrayContaining(others));
  });

  it('cherche au flair une seule sorte de trouvaille', () => {
    offers().set(ids, HOME);
    town.hideGrapes([]);
    town.hideDucklings([]);
    for (const icon of ['triage', 'grapes', 'duckling'] as const) expect(town.nearestFind(0, 0, icon)?.icon).toBe(icon);
    offers().set([], HOME);
    expect(town.nearestFind(0, 0, 'triage')).toBeNull();
  });

  it('change les offres et leurs cachettes quand le vent tourne, pas avant', () => {
    offers().set(ids, HOME);
    const before = offers().list;
    expect(offers().shuffle(WIND - 1, HOME)).toBe(false);
    expect(offers().list).toEqual(before);
    expect(offers().shuffle(WIND, HOME)).toBe(true);
    const after = offers().list;
    expect(after).toHaveLength(HIDDEN);
    expect(after.filter(({ id }) => before.some((offer) => offer.id === id))).toEqual([]);
    expect(after.filter(({ x, z }) => before.some((offer) => offer.x === x && offer.z === z))).toEqual([]);
    for (const { id } of before) expect(spotOf(id)).toBeUndefined();
    expect(offers().shuffle(WIND + 1, HOME)).toBe(false);
    // Avec peu d'offres, les mêmes reviennent, mais ailleurs.
    offers().set(['seule'], HOME);
    const [alone] = offers().list;
    expect(offers().shuffle(WIND * 3, HOME)).toBe(true);
    expect(offers().list).toHaveLength(1);
    expect([offers().list[0].x, offers().list[0].z]).not.toEqual([alone.x, alone.z]);
  });

  it('fait tomber une étoile chaque nuit, et l’éteint au matin sans perdre l’offre', () => {
    offers().set(ids, HOME);
    live(30, 0);
    expect(offers().list.some(({ kind }) => kind === 'star')).toBe(false);
    live(30, 1);
    const star = offers().list.find(({ kind }) => kind === 'star')!;
    expect(Math.hypot(star.x - HOME.x, star.z - HOME.z)).toBeGreaterThan(25);
    expect(spotOf(star.id)).toBeDefined();
    expect([offers().takeLaunch(), offers().takeLaunch()]).toEqual([true, false]);
    expect([offers().takeLanding(), offers().takeLanding()]).toEqual([true, false]);
    // La même liste, relue : l'étoile reste où elle est.
    offers().set([...ids], HOME);
    expect(offers().list).toContainEqual(star);
    live(1, 0);
    expect(offers().list.some(({ kind }) => kind === 'star')).toBe(false);
    expect(spotOf(star.id)).toBeUndefined();
  });

  it('garde jusqu’au bout l’étoile demandée par la console, puis la retire une fois l’offre triée', () => {
    offers().set(ids, HOME);
    expect(offers().fall(HOME, true)).toBe(true);
    expect(offers().fall(HOME, true)).toBe(false);
    live(5, 0);
    const star = offers().list.find(({ kind }) => kind === 'star')!;
    expect(star).toBeDefined();
    offers().set(ids.filter((id) => id !== star.id), HOME);
    expect(offers().list.some(({ kind }) => kind === 'star')).toBe(false);
  });

  it('pose l’étoile n’importe où en ville, même si l’on est sur l’autre île', () => {
    offers().set(ids, HOME);
    const { far, town: near } = layout;
    const lands: { x: number; z: number }[] = [];
    for (const player of [HOME, { x: far.gate.x, z: far.gate.z }, { x: near.west, z: near.north }]) {
      for (let i = 0; i < 12; i++) {
        kit.view.value = i;
        expect(offers().fall(player, true)).toBe(true);
        live(5, 0);
        const star = offers().list.find(({ kind }) => kind === 'star')!;
        lands.push(star);
        expect(Math.hypot(star.x - player.x, star.z - player.z)).toBeGreaterThan(40);
        expect(star.x).toBeGreaterThanOrEqual(near.west);
        expect(town.ground(star.x, star.z)).toBeGreaterThan(WATER_LEVEL);
        offers().set(ids.filter((id) => id !== star.id), player);
        offers().set(ids, player);
      }
    }
    // Elle couvre la ville entière, d'un bord à l'autre, pas seulement les abords du renard.
    for (const [axis, size] of [['x', near.east - near.west], ['z', near.south - near.north]] as const) {
      const places = lands.map((land) => land[axis]);
      expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(size * 0.6);
    }
  });

  it('n’a pas d’étoile à offrir quand il ne reste qu’une offre, ou aucune', () => {
    offers().set(['seule'], HOME);
    expect(offers().list).toHaveLength(1);
    expect(offers().fall(HOME)).toBe(false);
    offers().set([], HOME);
    expect(offers().list).toEqual([]);
  });
});

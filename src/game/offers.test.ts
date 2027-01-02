import { describe, expect, it } from 'vitest';
import { HIDDEN, alternate, hideOffers, leastSeen, type Hideout } from './offers';

const spot = (kind: Hideout['kind'], x: number): Hideout => ({ kind, x, z: 0, yaw: 0 });
const hideouts = Array.from({ length: 10 }, (_, i) => spot('scroll', 100 + i * 20));
const ids = (count: number) => Array.from({ length: count }, (_, i) => `o${i}`);
const fresh = { before: new Map<string, number>(), used: new Map<number, number>(), player: { x: 0, z: 0 } };

describe('offres cachées en ville', () => {
  it('cache les premières offres de la liste, chacune à sa place, sans dépasser la limite', () => {
    const places = hideOffers(ids(30), hideouts, fresh);
    expect([...places.keys()]).toEqual(ids(HIDDEN));
    expect(new Set(places.values()).size).toBe(HIDDEN);
  });

  it('garde une offre pour l’étoile filante, sauf s’il n’y en a qu’une', () => {
    expect(hideOffers(ids(4), hideouts, fresh).size).toBe(3);
    expect(hideOffers(ids(1), hideouts, fresh).size).toBe(1);
    expect(hideOffers([], hideouts, fresh).size).toBe(0);
  });

  it('remplace une offre triée sans déplacer les autres, ailleurs que là où elle était', () => {
    const before = hideOffers(ids(30), hideouts, fresh);
    const gone = before.get('o2')!;
    const after = hideOffers(ids(30).filter((id) => id !== 'o2'), hideouts, { before, used: new Map([[gone, 1]]), player: { x: 0, z: 0 } });
    for (const id of ['o0', 'o1', 'o3', 'o4', 'o5']) expect(after.get(id)).toBe(before.get(id));
    expect(after.get('o6')).toBeDefined();
    expect([...after.values()]).not.toContain(gone);
  });

  it('ne fait pas surgir une offre près du renard tant qu’il reste d’autres places', () => {
    const places = hideOffers(ids(3), hideouts, { ...fresh, player: { x: 100, z: 0 } });
    for (const index of places.values()) expect(hideouts[index].x).toBeGreaterThan(144);
  });

  it('reprend une cachette déjà fouillée quand il n’y en a plus d’autre', () => {
    const [only] = hideouts;
    expect(hideOffers(ids(3), [only], { ...fresh, used: new Map([[0, 1]]) })).toEqual(new Map([['o0', 0]]));
  });

  it('reprend d’abord la cachette qui n’a pas servi depuis le plus longtemps', () => {
    const used = new Map(hideouts.map((_, index) => [index, index === 7 ? 1 : 2]));
    expect(hideOffers(ids(1), hideouts, { ...fresh, used }).get('o0')).toBe(7);
  });

  it('montre d’abord les offres que l’on a le moins vues', () => {
    expect(leastSeen(['a', 'b', 'c', 'd'], new Map([['a', 2], ['b', 1]]))).toEqual(['c', 'd', 'b', 'a']);
  });

  it('oublie une cachette qui n’existe plus dans la nouvelle ville', () => {
    expect(hideOffers(ids(2), hideouts.slice(0, 2), { ...fresh, before: new Map([['o0', 9]]) })).toEqual(new Map([['o0', 0]]));
  });

  it('alterne les sortes de cachettes', () => {
    expect(alternate([[spot('poster', 1)], [spot('scroll', 2), spot('scroll', 3)], []]).map(({ x }) => x)).toEqual([1, 2, 3]);
    expect(alternate([])).toEqual([]);
  });
});

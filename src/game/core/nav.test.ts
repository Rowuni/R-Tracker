import { describe, expect, it, vi } from 'vitest';
import { NavGrid, Seeker, pace, type Point } from './nav';
import { SeeThrough, crosses, type Screen } from './see-through';

/** Un mur nord-sud percé d'une porte tout au sud. */
const wall = ({ x, z }: Point) => Math.abs(x) < 0.6 && z < 8;
const grid = (blocked: (p: Point) => boolean) =>
  new NavGrid({ west: -10, north: -10, width: 20, depth: 20, cell: 0.5, cost: (x, z) => (blocked({ x, z }) ? Infinity : 1) });

describe('trajets', () => {
  it('contournent un mur au lieu de le traverser', () => {
    const path = grid(wall).path({ x: -5, z: 0 }, { x: 5, z: 0 })!;
    expect(path[0]).toEqual({ x: -5, z: 0 });
    expect(path.at(-1)).toEqual({ x: 5, z: 0 });
    expect(pace(path, 0.1).some(wall)).toBe(false);
  });

  it('vont tout droit quand rien ne gêne', () => {
    const path = grid(() => false).path({ x: -5, z: 1 }, { x: 5, z: 1 })!;
    const length = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);
    expect(length).toBeLessThan(10.6);
  });

  it('n’existent pas si tout est fermé, puis reviennent quand le mur tombe', () => {
    let closed = true;
    const nav = grid(({ x }) => closed && Math.abs(x) < 0.6);
    expect(nav.path({ x: -5, z: 0 }, { x: 5, z: 0 })).toBeNull();
    closed = false;
    nav.refresh();
    expect(nav.path({ x: -5, z: 0 }, { x: 5, z: 0 })).not.toBeNull();
  });

  it('se cherchent en plusieurs fois sans changer de résultat', () => {
    const [once, slowly] = [new Seeker(grid(wall)), new Seeker(grid(wall))];
    const [from, to] = [{ x: -5, z: 0 }, { x: 5, z: 0 }];
    let path = slowly.path(from, to, 0);
    let turns = 0;
    while (path === undefined && turns++ < 10_000) path = slowly.path(from, to, 0);
    expect(path).toEqual(once.path(from, to));
  });

  it('se découpent en pas réguliers, dans le sens de la marche', () => {
    const steps = pace([{ x: 0, z: 0 }, { x: 0, z: 2 }, { x: 2, z: 2 }], 1);
    expect(steps.map((p) => [p.x, p.z])).toEqual([[0, 1], [0, 2], [1, 2], [2, 2]]);
    expect(steps[3].yaw).toBeCloseTo(Math.PI / 2);
    expect(pace([{ x: 0, z: 0 }, { x: 0, z: 9 }], 1, 3)).toHaveLength(3);
  });
});

describe('ce qui cache le renard', () => {
  const tower = (show = vi.fn()): Screen => ({ x: 0, z: 5, hx: 2, hz: 1, bottom: 0, top: 8, show });

  it('est repéré entre la caméra et lui', () => {
    expect(crosses(tower(), [0, 4, 12], [0, 1, 0])).toBe(true);
    expect(crosses(tower(), [0, 4, -12], [0, 1, 0])).toBe(false);
    expect(crosses(tower(), [0, 30, 6], [0, 9, 4])).toBe(false);
  });

  it('laisse voir le toit sur lequel il est posé, sauf si une tour passe devant', () => {
    const show = vi.fn();
    const screens = new SeeThrough();
    const part = (z: number, hz: number, top: number) => ({ x: 0, z, hx: 4, hz, top, cos: 1, sin: 0 });
    // Un socle de 5 m, et une tour de 20 m sur sa moitié nord.
    screens.add({ x: 0, z: 0, hx: 4, hz: 4, bottom: 0, top: 20, parts: [part(0, 4, 5), part(-2, 2, 20)], show });
    const settle = (camera: readonly [number, number, number]) => { for (let i = 0; i < 120; i++) screens.update(0.016, camera, [0, 5, 2]); };
    settle([0, 9, 12]);
    expect(show).not.toHaveBeenCalled();
    settle([0, 9, -12]);
    expect(show.mock.lastCall![0]).toBeLessThan(0.2);
  });

  it('s’efface en entier et peu à peu, puis revient', () => {
    const show = vi.fn();
    const screens = new SeeThrough();
    screens.add(tower(show));
    screens.update(0.016, [0, 4, 12], [0, 0, 0]);
    expect(show.mock.lastCall![0]).toBeGreaterThan(0.8);
    for (let i = 0; i < 120; i++) screens.update(0.016, [0, 4, 12], [0, 0, 0]);
    expect(show.mock.lastCall![0]).toBeLessThan(0.2);
    for (let i = 0; i < 120; i++) screens.update(0.016, [0, 4, -12], [0, 0, 0]);
    expect(show.mock.lastCall![0]).toBe(1);
  });
});

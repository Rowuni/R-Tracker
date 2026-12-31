import { describe, expect, it } from 'vitest';
import { finish } from '../core/job';
import { BOULEVARD, FAR_LOTS, MARGIN, createLayout } from './layout';
import { LEG, cut, footOf, wayThrough } from './roads';
import { GRASS, STREET, Surfaces } from './surfaces';
import { createTerrain } from './terrain';

const layout = createLayout([24, 10]);
const terrain = createTerrain(layout);
const surfaces = new Surfaces(layout);
const SIZE = 64;
const lengthOf = (path: readonly { x: number; z: number }[]): number => path.slice(1).reduce((sum, { x, z }, i) => sum + Math.hypot(x - path[i].x, z - path[i].z), 0);
const tiles: [number, number][] = [];
for (let x = Math.floor((layout.far.town.west - MARGIN) / SIZE); x * SIZE < layout.town.east + MARGIN; x++) {
  for (let z = Math.floor((layout.town.north - MARGIN) / SIZE); z * SIZE < BOULEVARD + MARGIN; z++) tiles.push([x * SIZE, z * SIZE]);
}

describe('revêtements', () => {
  it('couvrent chaque case pavée une seule fois : deux couches au même endroit clignoteraient', () => {
    for (const [x, z] of [[0, -128], [-128, 0], [64, 0], [Math.floor(layout.far.town.east / SIZE) * SIZE, 0]]) {
      const covered = new Uint8Array(SIZE * SIZE);
      const geometry = finish(surfaces.pave(x, z, SIZE, terrain.relief, covered))!;
      const [positions, normals, order] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getIndex()!];
      let flat = 0;
      for (let i = 0; i < order.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => order.getX(i + k));
        if (normals.getY(a) < 0.5) continue;
        flat += Math.abs((positions.getX(b) - positions.getX(a)) * (positions.getZ(c) - positions.getZ(a)) - (positions.getX(c) - positions.getX(a)) * (positions.getZ(b) - positions.getZ(a))) / 2;
      }
      let paved = 0;
      for (let i = 0.25; i < SIZE; i += 0.5) for (let j = 0.25; j < SIZE; j += 0.5) if (surfaces.at(x + i, z + j) !== GRASS) paved += 0.25;
      expect(flat).toBeCloseTo(paved, 1);
      expect(covered.some((v) => v === 1)).toBe(true);
    }
  });

  it('gardent leurs lignes blanches sur la chaussée, chacune une seule fois', () => {
    const marks = tiles.flatMap(([x, z]) => surfaces.markings(x, z, SIZE));
    expect(marks.length).toBeGreaterThan(400);
    // Le trait entier, pas seulement son milieu.
    const ends = marks.flatMap(({ x, z, ux, uz, length }) => [-0.48, 0, 0.48].map((k) => ({ x: x + ux * length * k, z: z + uz * length * k })));
    expect(ends.filter((p) => surfaces.at(p.x, p.z) !== STREET)).toEqual([]);
    expect(new Set(marks.map((m) => `${m.x.toFixed(2)}:${m.z.toFixed(2)}`)).size).toBe(marks.length);
  });

  it('laissent l’herbe sous le trottoir qui la borde, jamais au-dessus', () => {
    for (const street of layout.near.streets.filter((s) => !s.avenue)) {
      for (let at = 2; at < street.length; at += 3) {
        for (const side of [-7.2, 7.2]) {
          const { x, z } = street.beside(at, side);
          if (surfaces.at(x, z) === GRASS) expect(terrain.height(x, z)).toBeLessThan(terrain.relief(x, z) + 0.16);
        }
      }
    }
  });
});

describe('trajets par les rues', () => {
  const square = { x: 0, z: 13 };
  const far = layout.lots.filter((lot) => lot.index >= FAR_LOTS).at(-1)!;
  const goals = [layout.lots[40], layout.lots[250], layout.lots[600], far];

  it('restent sur la chaussée du début à la fin, pont compris', () => {
    const { bridge } = layout;
    for (const goal of goals) {
      const way = wayThrough(layout, square, goal);
      const off = way.filter((p) => surfaces.at(p.x, p.z) !== STREET && Math.abs(p.x - bridge.x) > bridge.w / 2 + 1);
      expect(off).toEqual([]);
      expect(Math.hypot(way.at(-1)!.x - goal.x, way.at(-1)!.z - goal.z)).toBeLessThan(12);
      // Continu : aucun saut d'une rue à l'autre, hors de la route du pont.
      for (let i = 1; i < way.length; i++) expect(Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z)).toBeLessThan(Math.abs(way[i].z - BOULEVARD) < 1 ? 400 : 4.5);
    }
  });

  it('ne font pas de grand détour', () => {
    for (const goal of goals.slice(0, 3)) {
      const straight = Math.abs(goal.x - square.x) + Math.abs(goal.z - square.z);
      expect(lengthOf(wayThrough(layout, square, goal))).toBeLessThan(straight * 1.5 + 90);
    }
  });

  it('se coupent en étapes', () => {
    const way = wayThrough(layout, square, layout.lots[600]);
    expect(lengthOf(cut(way, LEG))).toBeCloseTo(LEG, 3);
    expect(cut(way, 1e6)).toEqual(way);
  });

  it('partent du point de la chaussée le plus proche', () => {
    for (const lot of layout.lots.slice(0, 200)) {
      const foot = footOf(layout.near, lot);
      expect(surfaces.at(foot.x, foot.z)).toBe(STREET);
      expect(Math.hypot(foot.x - lot.x, foot.z - lot.z)).toBeLessThan(7.6);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { greenery, themeOf } from './greens';
import { createLayout, type Lot } from './layout';
import { createTerrain } from './terrain';

const layout = createLayout([12, 4]);
const terrain = createTerrain(layout);
const flat = { ground: () => 0, grove: () => 0 };
const real = { ground: (x: number, z: number) => terrain.height(x, z), grove: () => 0 };
/** Place d'un point dans son terrain : le long de la façade, puis vers la rue. */
const local = ({ x: lx, z: lz, yaw }: Lot, { x, z }: { x: number; z: number }) => ({ across: (x - lx) * Math.cos(yaw) - (z - lz) * Math.sin(yaw), out: (x - lx) * Math.sin(yaw) + (z - lz) * Math.cos(yaw) });

describe('espaces verts', () => {
  it('montre un peu de tout, et jamais deux fois la même chose côte à côte', () => {
    expect(new Set(layout.lots.map((lot) => themeOf(lot, flat))).size).toBe(7);
    for (const plan of [layout.near, layout.far]) {
      plan.streets.forEach((_, index) => {
        const mine = plan.lots.filter((lot) => lot.street === index && lot.side === 1).sort((a, b) => a.at - b.at);
        const themes = mine.map((lot) => themeOf(lot, flat));
        // Une rue boisée enchaîne les bosquets ; ailleurs, deux voisins diffèrent.
        const wooded = themes.every((theme) => theme === 'grove' || theme === 'lake');
        const twins = themes.filter((theme, i) => i > 0 && theme === themes[i - 1]);
        expect(wooded ? [] : twins, `rue ${index}`).toEqual([]);
      });
    }
  });

  it('tient dans son terrain, posé sur le sol, et toujours identique', () => {
    for (const lot of layout.lots.slice(0, 80)) {
      const items = greenery(lot, real);
      expect(items.length).toBeGreaterThan(5);
      expect(greenery(lot, real).map(({ x, z }) => [x, z])).toEqual(items.map(({ x, z }) => [x, z]));
      for (const item of items) {
        const { across, out } = local(lot, item);
        expect(Math.abs(across), item.recipe.key).toBeLessThan(6);
        expect(out, item.recipe.key).toBeLessThanOrEqual(0);
        expect(out, item.recipe.key).toBeGreaterThan(-9.2);
        expect(item.y! - terrain.height(item.x, item.z)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('ne met ni bassin ni dallage sur une pente', () => {
    const slope = { ...flat, ground: (x: number, z: number) => (x + z) * 0.2 };
    for (const lot of layout.lots) expect(['grove', 'orchard']).toContain(themeOf(lot, slope));
  });
});

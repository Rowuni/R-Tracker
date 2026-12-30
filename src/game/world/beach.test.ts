import { describe, expect, it } from 'vitest';
import { beachItems } from './beach';
import { PORT, createLayout } from './layout';

const layout = createLayout([12, 1]);
const flat = { level: () => 0.2 };

describe('plage', () => {
  it('est décorée d’un bout à l’autre, port mis à part, et toujours pareil', () => {
    const { town } = layout;
    const items = beachItems(town, flat);
    expect(items).toEqual(beachItems(town, flat));
    const xs = items.map((item) => item.x).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(town.west + 12);
    expect(xs.at(-1)).toBeGreaterThan(town.east - 12);
    expect(xs.some((x) => Math.abs(x - PORT.x) < PORT.w / 2)).toBe(false);
    expect(new Set(items.map((item) => item.recipe.key)).size).toBeGreaterThan(8);
  });

  it('ne pose rien là où le sable penche ou finit dans l’eau', () => {
    expect(beachItems(layout.town, { level: () => null })).toEqual([]);
  });
});

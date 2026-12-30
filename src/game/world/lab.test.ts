import { describe, expect, it } from 'vitest';
import { ISLAND_COMPANIES, ISLAND_PARTS } from '@shared/trials';
import { normalizeText } from '@shared/text';
import { BRANDS, brandOf } from '../brands';
import { seedOf } from '../core/model';
import { INDUSTRIES, industryOf } from '../industries';
import { FORMS, LANDMARKS } from '../models/brand-forms';
import { shapeOf } from '../models/buildings';
import { LOOKS, shapeFor } from '../models/industry-buildings';
import { EXHIBITS, exhibitItems } from './exhibits';
import { themeOf } from './greens';
import { LAB_GREENS, LAB_LOTS, labAddresses } from './lab';
import { FIRST, createLayout, within } from './layout';
import { createTerrain } from './terrain';

const layout = createLayout(FIRST, true);
const lab = layout.lab!;
const seed = (name: string) => seedOf(normalizeText(name));

describe('île d’essai', () => {
  it('n’existe que si on la demande', () => {
    expect(createLayout(FIRST).lab).toBeNull();
    expect(createLayout(FIRST).id).not.toBe(layout.id);
  });

  it('a un bâtiment de chaque sorte', () => {
    const { sectors, plain, forms, landmarks } = ISLAND_PARTS;
    expect(new Set(sectors.map((name) => `${industryOf(name, [])}:${shapeFor(seed(name))}`)).size).toBe(INDUSTRIES.length * LOOKS);
    const lotOf = (name: string) => lab.lots[ISLAND_COMPANIES.indexOf(name)];
    expect(plain.map((name) => shapeOf({ seed: seed(name), size: 1, district: lotOf(name).district })).slice(0, 6)).toEqual(['gable', 'shop', 'brick', 'loft', 'office', 'tower']);
    expect(plain.every((name) => industryOf(name, []) === null)).toBe(true);
    const looks = [...forms, ...landmarks].map((name) => brandOf(name)!.look);
    const shown = new Set(looks.map((look) => ('landmark' in look ? look.landmark : look.form)));
    expect([...Object.keys(FORMS), ...Object.keys(LANDMARKS)].filter((id) => !shown.has(id as never))).toEqual([]);
    expect(BRANDS.length).toBeGreaterThan(shown.size);
  });

  it('montre chaque sorte d’espace vert sur les terrains restés libres', () => {
    const free = lab.lots.slice(ISLAND_COMPANIES.length);
    expect(new Set(free.map((lot) => themeOf(lot, { ground: () => 0 }))).size).toBe(LAB_GREENS);
  });

  it('donne son terrain à chaque entreprise, sans que deux se touchent', () => {
    const addresses = labAddresses(ISLAND_COMPANIES.map((name) => ({ key: name, name })));
    expect(Object.values(addresses).sort((a, b) => a - b)).toEqual(ISLAND_COMPANIES.map((_, i) => LAB_LOTS + i));
    for (const [i, a] of lab.lots.entries()) for (const b of lab.lots.slice(i + 1)) expect(a.yaw === b.yaw && Math.abs(a.x - b.x) < 14).toBe(false);
  });

  it('range tous les décors sur l’herbe, à plat, chacun avec son nom', () => {
    const items = exhibitItems(lab);
    const names = new Set(items.map(({ recipe }) => recipe.key));
    for (const { key } of EXHIBITS.flat()) expect(names.has(key) && names.has(`label:${key}`), key).toBe(true);
    for (const { x, z, recipe } of items) expect(within(lab.field, x, z, 1), `${recipe.key} ${x} ${z}`).toBe(true);
    const terrain = createTerrain(layout);
    for (const { x, z } of [...items, ...lab.lots]) expect(terrain.height(x, z)).toBe(0);
  });
});

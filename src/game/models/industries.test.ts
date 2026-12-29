import { DEFAULT_COLUMNS, createPipeline } from '@shared/pipeline';
import { trialBackup } from '../../../server/trial-data';
import { groupCompanies } from '../companies';
import { seedOf } from '../core/model';
import { describe, expect, it } from 'vitest';
import { Kit } from '../core/kit';
import { INDUSTRIES } from '../industries';
import { companyBuilding } from './buildings';
import { critter } from './characters';
import { LOOKS, shapeFor } from './industry-buildings';
import { INTERIORS } from './industry-interiors';

/** Une entreprise de chaque allure. */
const SEEDS = Array.from({ length: LOOKS }, (_, i) => 7 + i * 8192);

/** Emprise la plus large qu'un terrain accepte, trottoir et voisins compris. */
const [WIDEST, DEEPEST] = [11.5, 9.5];

describe('bâtiments par secteur', () => {
  it.each(INDUSTRIES)('%s : tient sur son terrain, et s’entre par le milieu', (industry) => {
    const kit = new Kit();
    expect(SEEDS.map(shapeFor)).toEqual([0, 1, 2]);
    for (const [seed, size] of SEEDS.flatMap((s) => [1, 2, 4].map((n) => [s, n]))) {
      const building = companyBuilding({ seed, open: true, size, district: 'old', industry });
      expect(building.width).toBeLessThanOrEqual(WIDEST);
      expect(building.depth).toBeLessThanOrEqual(DEEPEST);
      const footings = kit.footings(building.model, { voxel: 0.25, precise: true }, building.key);
      for (const { x, z, w, d } of footings) {
        expect(Math.abs(x) + w / 2, building.key).toBeLessThanOrEqual(6.6);
        expect(z - d / 2).toBeGreaterThanOrEqual(-DEEPEST / 2 - 0.8);
      }
      // Rien ne barre l'endroit où l'on frappe.
      const door = building.depth / 2 + 1.5;
      expect(footings.some((f) => f.top > 0.45 && Math.abs(f.x) < f.w / 2 + 0.4 && Math.abs(f.z - door) < f.d / 2 + 0.3), building.key).toBe(false);
    }
  });

  it('se reconnaissent : chaque secteur a sa forme, son intérieur et sa tenue', () => {
    const shapes = INDUSTRIES.flatMap((industry) => SEEDS.map((seed) => companyBuilding({ seed, open: true, size: 1, district: 'old', industry })));
    expect(new Set(shapes.map((b) => b.key)).size).toBe(INDUSTRIES.length * LOOKS);
    expect(new Set(shapes.map((b) => JSON.stringify(b.model))).size).toBe(shapes.length);
    expect(Object.keys(INTERIORS).sort()).toEqual([...INDUSTRIES].sort());
    const outfits = INDUSTRIES.map((industry) => JSON.stringify([critter('bear', industry).head, critter('bear', industry).body]));
    expect(new Set([...outfits, JSON.stringify([critter('bear').head, critter('bear').body])]).size).toBe(INDUSTRIES.length + 1);
  });

  it('sont tous dans la base d’essai « secteurs », une rue par secteur', () => {
    const { applications } = trialBackup('sectors', new Date('2026-12-28T12:00:00Z'), 'fr');
    const companies = groupCompanies(applications, createPipeline(DEFAULT_COLUMNS));
    const looks = companies.map((c) => `${c.industry}:${shapeFor(seedOf(c.key))}`);
    expect([...new Set(looks)].sort()).toEqual(INDUSTRIES.flatMap((industry) => [0, 1, 2].map((shape) => `${industry}:${shape}`)).sort());
    expect(new Set(companies.map((c) => `${c.place.key}:${c.industry}`)).size).toBe(INDUSTRIES.length);
  });

  it('garde un immeuble ordinaire sans secteur, ou volets clos', () => {
    const spec = { seed: 7, size: 1, district: 'old' } as const;
    expect(companyBuilding({ ...spec, open: true }).key).toMatch(/^(?:gable|shop|brick)/);
    expect(companyBuilding({ ...spec, open: false, industry: 'finance' }).key).toMatch(/^(?:gable|shop|brick)/);
  });

  it('ne met des toiles d’araignée que sous le toit d’une entreprise silencieuse', () => {
    const [lively, dusty] = [false, true].map((silent) => companyBuilding({ seed: 7, open: true, silent, size: 1, district: 'old', industry: 'tech' }));
    const webs = (model: typeof dusty.model) => model.filter((p) => p.color === 0xf4f2ec);
    expect(webs(lively.model)).toEqual([]);
    expect(webs(dusty.model).length).toBeGreaterThan(5);
    expect(webs(dusty.model).every((p) => p.at[1] > 3)).toBe(true);
  });
});

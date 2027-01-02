import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, createPipeline } from '@shared/pipeline';
import { trialBackup } from '../../../server/trial-data';
import { BRANDS, brandOf } from '../brands';
import { groupCompanies } from '../companies';
import { Kit } from '../core/kit';
import { voxelize } from '../core/voxel';
import { COMPANY } from '../world/town/facade';
import { FORMS, LANDMARKS } from './brand-forms';
import { PROPS } from './brand-props';
import { companyBuilding } from './buildings';

const named = (company: string) => brandOf(company)?.label ?? null;
/** Une entreprise de chaque monument et de chaque allure : au-delà, seules les couleurs changent. */
const SAMPLES = [...new Map(BRANDS.map((brand) => ['landmark' in brand.look ? brand.look.landmark : brand.look.form, brand])).values()];

describe('entreprises connues', () => {
  it.each([
    ['Orange', 'Orange'], ['ORANGE FRANCE', 'Orange'], ['Groupe Orange', 'Orange'], ['BNP Paribas CIB', 'BNP Paribas'], ['L’Oréal Luxe', 'L\'Oréal'], ['Uber Eats France', 'Uber Eats'], ['Uber', 'Uber'], ['H&M', 'H&M'],
    ['SNCF Connect & Tech', 'SNCF'], ['l’Élysée', 'Gouvernement Français'], ['Gouvernement français', 'Gouvernement Français'], ['Direction technique - Airbus', 'Airbus'], ['Capgemini Engineering', 'Capgemini'], ['Orange Cyberdefense', 'Orange Cyberdefense'],
  ])('reconnaît « %s »', (company, expected) => expect(named(company)).toBe(expected));

  it.each(['Orange Bleue', 'Casino de Deauville', 'Alan Dupont', 'Bel Air', 'Paul Hartmann', 'Studio Mars', 'Mairie de Récif', 'Quartz Banque', ''])('ne confond pas « %s » avec une autre', (company) => expect(named(company)).toBeNull());

  it('ont chacune leur nom, leur bâtiment et un dessin qui existe', () => {
    expect(BRANDS.length).toBeGreaterThan(600);
    expect(new Set(BRANDS.map(({ id }) => id)).size).toBe(BRANDS.length);
    expect(BRANDS.filter(({ label, id }) => brandOf(label)?.id !== id).map(({ label }) => label)).toEqual([]);
    for (const { label, look } of BRANDS) {
      if ('landmark' in look) expect(look.landmark in LANDMARKS, label).toBe(true);
      else expect(look.form in FORMS && look.prop in PROPS && [look.wall, look.accent, look.second].every((c) => c >= 0 && c <= 0xffffff), label).toBe(true);
    }
    expect(new Set(BRANDS.map(({ look }) => JSON.stringify(look))).size).toBe(BRANDS.length);
  });

  it('passent avant les étiquettes', () => {
    const { applications } = trialBackup('brands', new Date('2026-12-30T12:00:00Z'), 'fr');
    const read = (branded: boolean) => groupCompanies(applications.map((a) => ({ ...a, tags: ['restauration'] })), createPipeline(DEFAULT_COLUMNS), new Set(), branded);
    expect(read(true).filter((c) => !c.brand || c.brand.industry !== c.industry).map((c) => c.name)).toEqual([]);
    // En ville, leur bâtiment reste en réserve : seul leur secteur compte.
    expect(read(false).filter((c) => c.brand || c.industry !== brandOf(c.name)?.industry).map((c) => c.name)).toEqual([]);
  });

  it.each(SAMPLES.map((brand) => [brand.label, brand] as const))('%s : tient sur son terrain, et son enseigne se lit', (_, brand) => {
    const kit = new Kit();
    for (const size of [1, 4]) {
      for (const silent of [false, true]) {
        const building = companyBuilding({ seed: 7, size, silent, district: 'old', industry: brand.industry, brand });
        const { model, key, sign } = building;
        expect(building.width, key).toBeLessThanOrEqual(11.5);
        expect(building.depth, key).toBeLessThanOrEqual(9.5);
        const footings = kit.footings(model, COMPANY, key);
        expect(footings.filter((f) => f.from === undefined).length, key).toBeLessThanOrEqual(8);
        expect(footings.length, key).toBeLessThanOrEqual(14);
        for (const { x, z, w, d } of footings) {
          expect(Math.abs(x) + w / 2, key).toBeLessThanOrEqual(6.6);
          expect(z - d / 2, key).toBeGreaterThanOrEqual(-9.5 / 2 - 0.8);
        }
        const door = building.depth / 2 + 1.5;
        expect(footings.some((f) => f.top > 0.45 && Math.abs(f.x) < f.w / 2 + 0.4 && Math.abs(f.z - door) < f.d / 2 + 0.3), key).toBe(false);
        const { cells, size: [w, , d], origin } = voxelize(model, 0.25);
        const crossing = cells.findIndex((cell, n) => {
          if (cell === 0) return false;
          const [x, y, front] = [(n % w) + origin[0] + 0.5, Math.floor(n / (w * d)) + origin[1] + 0.5, (Math.floor(n / w) % d) + origin[2] + 1].map((v) => v * 0.25);
          return front > sign.z - 0.17 && Math.abs(x) < sign.width / 2 && y > sign.y && y < sign.y + 1.2;
        });
        expect(crossing, key).toBe(-1);
      }
    }
  });
});

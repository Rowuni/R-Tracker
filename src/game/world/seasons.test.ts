import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { STEP } from '../core/colliders';
import { Kit } from '../core/kit';
import { COVERED } from '../core/mesh-data';
import { box, prism, type Model } from '../core/model';
import { DRESSES } from '../models/seasons';
import { SEASONS } from '../season';
import { EXHIBITS, extentOf } from './exhibits';
import { garden } from './greens';
import { POND, WATER_LEVEL, createLayout } from './layout';
import { SEASONAL_RECIPES, touchesOf } from './seasonal';
import { ICE, createTerrain } from './terrain';
import { strengthOf } from './weather';

const layout = createLayout([12, 4]);
const summer = createTerrain(layout);
const winter = createTerrain(layout, 'winter');
const flat = { ground: () => 0, grove: () => 0 };
const THEMES = ['lake', 'garden', 'grove', 'playground', 'zen', 'orchard', 'bandstand'] as const;
const PLOT = { x: 0, z: 0, yaw: 0, w: 12 };

/** Tous les points de l'étang, au mètre près. */
const pond = Array.from({ length: (POND.r * 2) ** 2 }, (_, i) => ({ x: Math.round(POND.x - POND.r + (i % (POND.r * 2))), z: Math.round(POND.z - POND.r + Math.floor(i / (POND.r * 2))) })).filter(({ x, z }) => summer.height(x, z) < WATER_LEVEL);

describe('hiver', () => {
  it('gèle les lacs, jamais la mer', () => {
    const frozen = pond.filter(({ x, z }) => winter.frozen(x, z));
    expect(pond.length).toBeGreaterThan(20);
    expect(frozen.length).toBeGreaterThan(pond.length / 2);
    for (const { x, z } of frozen) expect(winter.height(x, z)).toBeCloseTo(ICE, 2);
    expect(winter.shore(0, 400)).toBeGreaterThan(8);
    expect(winter.frozen(0, 400)).toBe(false);
  });

  it('laisse de l’eau chaude au raton laveur', () => {
    expect(pond.some(({ x, z }) => !winter.frozen(x, z))).toBe(true);
  });

  it('ne gèle rien aux autres saisons', () => {
    for (const { x, z } of pond) expect(summer.frozen(x, z)).toBe(false);
  });
});

describe('ce que la saison ajoute aux espaces verts', () => {
  it.each(SEASONS)('%s : chaque sorte de terrain garde ses ajouts chez elle', (season) => {
    for (const theme of THEMES) {
      for (const { dx, dz } of touchesOf(season, theme)) {
        expect(Math.abs(dx), theme).toBeLessThan(6);
        expect(dz, theme).toBeLessThanOrEqual(0);
        expect(dz, theme).toBeGreaterThan(-9.2);
      }
    }
  });

  it.each(SEASONS)('%s : au moins trois sortes de terrain changent', (season) => {
    expect(THEMES.filter((theme) => touchesOf(season, theme).length > 0).length).toBeGreaterThanOrEqual(3);
  });

  it('garde le même plan d’une saison à l’autre', () => {
    const keys = (season: (typeof SEASONS)[number]) => garden('garden', { ...PLOT, seed: 1 } as never, { ...flat, season }).filter(({ recipe }) => !recipe.key.startsWith('season:')).map(({ recipe, x, z }) => [recipe.key, x, z]);
    expect(keys('winter')).toEqual(keys('summer'));
  });

  it('ne bloque jamais la route avec un tas de feuilles', () => {
    expect(SEASONAL_RECIPES.leaves).toMatchObject({ loose: true, solid: undefined });
  });
});

describe('ce qui tombe', () => {
  it('vient par averses en hiver, sans arrêt au printemps et en automne', () => {
    const winterDay = Array.from({ length: 150 }, (_, time) => strengthOf('winter', time, 0));
    expect([Math.min(...winterDay), Math.max(...winterDay)]).toEqual([0, 1]);
    expect([strengthOf('spring', 75, 0), strengthOf('autumn', 75, 1)]).toEqual([1, 1]);
  });

  it('ne montre les lucioles que la nuit', () => {
    expect([strengthOf('summer', 0, 0), strengthOf('summer', 0, 1)]).toEqual([0, 1]);
  });
});

describe('décors', () => {
  it('touchent tous le sol : aucun ne flotte', () => {
    const models = [...EXHIBITS.flat(), ...SEASONS.flatMap((season) => Object.entries(DRESSES[season].models).map(([key, model]) => ({ key: `${season}:${key}`, model })))];
    expect(models.filter(({ model }) => extentOf(model).min.y > 0.05).map(({ key }) => key)).toEqual([]);
  });
});

describe('modèles habillés', () => {
  const geometryOf = (kit: Kit, model: Model, sheltered = false) => (kit.object(model, { voxel: 0.25, sheltered }).children[0] as Mesh).geometry;
  const [plain, snowy, golden] = [new Kit(), new Kit(DRESSES.winter), new Kit(DRESSES.autumn)];

  it('pose une couche de neige sur les toits, sauf à l’abri', () => {
    const roof = [prism(0, 0, 0, 4, 2, 4, 0xe8722a)];
    const top = (kit: Kit, sheltered = false) => {
      const geometry = geometryOf(kit, roof, sheltered);
      geometry.computeBoundingBox();
      return geometry.boundingBox!.max.y;
    };
    expect(top(snowy)).toBeCloseTo(top(plain) + 0.25);
    expect(top(snowy, true)).toBeCloseTo(top(plain));
  });

  it('ne met pas de neige sous un toit', () => {
    const shed = [box(0, 0, 0, 2, 0.25, 2, 0xffffff), box(-0.5, 2, 0, 1, 0.25, 2, 0xffffff)];
    const open = (kit: Kit) => {
      const { color, normal, position } = geometryOf(kit, shed).attributes;
      const floor = Array.from({ length: position.count }, (_, i) => i).filter((i) => normal.getY(i) > 0.5 && position.getY(i) < 1);
      return new Set(floor.map((i) => Number(color.getW(i).toFixed(2))));
    };
    expect(open(snowy)).toEqual(new Set([1, COVERED]));
    expect(open(plain)).toEqual(new Set([1]));
  });

  it.each(['green:lake', 'hub:pool'])('%s : la glace porte le renard, et l’on y entre sans sauter', (key) => {
    const ice = snowy.footings([box(0, 0, 0, 1, 1, 1, 0)], { voxel: 0.125 }, key);
    const under = ice.filter((f) => Math.abs(f.x) <= f.w / 2 && Math.abs(f.z) <= f.d / 2);
    expect(under.length).toBeGreaterThan(0);
    for (const { top } of under) expect(top).toBeLessThan(STEP);
  });

  it('repeint les feuilles en automne, et laisse les haies vertes', () => {
    const paint = (kit: Kit, color: number) => [...geometryOf(kit, [box(0, 0, 0, 1, 1, 1, color)]).getAttribute('color').array.slice(0, 3)];
    expect(paint(golden, 0x6fae4a)).not.toEqual(paint(plain, 0x6fae4a));
    expect(paint(golden, 0x4e8f4a)).toEqual(paint(plain, 0x4e8f4a));
  });
});

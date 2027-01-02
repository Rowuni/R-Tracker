import { SCARECROW } from '../models/gardens';
import { BLANKET, IGLOO, LEAF_PILE, PADDLING_POOL, PENGUIN, PUMPKINS, SLED, SUNFLOWERS, TULIPS, snowman } from '../models/seasons';
import type { Season } from '../season';
import type { Theme } from './greens';
import { PROP } from './recipes';
import type { Item, Recipe } from './sectors';

const prop = (key: string, model: Recipe['model'], extra: Partial<Recipe> = {}): Recipe => ({ key: `season:${key}`, model, options: PROP, solid: true, ...extra });

export const SEASONAL_RECIPES = {
  snowman: prop('snowman', snowman(false), { soft: true }), foxman: prop('foxman', snowman(true), { soft: true }), igloo: prop('igloo', IGLOO, { hides: [1.7, 1.8] }), sled: prop('sled', SLED, { reach: 3 }), penguin: prop('penguin', PENGUIN, { reach: 3 }),
  tulips: prop('tulips', TULIPS, { options: { voxel: 0.0625, motion: 'sway' }, solid: undefined, reach: 3 }), blanket: prop('blanket', BLANKET, { options: { voxel: 0.0625 }, solid: undefined, reach: 3 }),
  sunflowers: prop('sunflowers', SUNFLOWERS, { options: { voxel: 0.125, motion: 'sway' } }), pool: prop('paddling', PADDLING_POOL),
  pumpkins: prop('pumpkins', PUMPKINS), leaves: prop('leaves', LEAF_PILE, { solid: undefined, loose: true }), scarecrow: prop('scarecrow', SCARECROW),
} satisfies Record<string, Recipe>;
type Name = keyof typeof SEASONAL_RECIPES;

/** Une place dans un terrain : quoi, puis le long de la façade, vers la rue, et tourné comment. */
type Touch = readonly [name: Name, dx: number, dz: number, yaw?: number];

/** Ce que chaque saison ajoute à chaque sorte d'espace vert, là où il reste de la place. */
const TOUCHES: Readonly<Record<Season, Partial<Record<Theme, readonly Touch[]>>>> = {
  winter: {
    lake: [['snowman', 1.4, -0.7]], garden: [['foxman', -5.1, -0.9, 0.4]], playground: [['igloo', 1, -4.4], ['sled', 3.4, -1.7, 0.7], ['snowman', -0.4, -1.4, 0.3]],
    zen: [['snowman', 5.2, -4.4, -0.5]], bandstand: [['snowman', 4.7, -3.6, -0.6]], orchard: [['foxman', 2.6, -4.9, 0.2]],
  },
  spring: {
    lake: [['tulips', 1.7, -0.6]], garden: [['tulips', -5.3, -1.7, Math.PI / 2], ['tulips', 5.3, -1.7, Math.PI / 2]], playground: [['tulips', -5.4, -1.7, Math.PI / 2]],
    bandstand: [['tulips', 3.6, -0.6], ['blanket', 4.2, -3.6, 0.3]], orchard: [['blanket', -2.3, -5, 0.4], ['tulips', 3.6, -0.5]],
  },
  summer: {
    garden: [['sunflowers', -5.3, -7.3, Math.PI / 2]], playground: [['pool', 1, -4.4]], bandstand: [['sunflowers', 4.6, -3.8, -0.5]], orchard: [['sunflowers', -2.4, -5.1], ['blanket', 2.6, -5, 0.3]],
  },
  autumn: {
    lake: [['pumpkins', 1.5, -0.8, 0.3]], garden: [['leaves', -5.1, -1.2, 0.5]], grove: [['leaves', -2.4, -0.9, 0.3]], playground: [['leaves', 5, -2.8, 0.9]],
    zen: [['leaves', 5.2, -5.4, 0.4]], orchard: [['pumpkins', 2.5, -5.2, 0.4]], bandstand: [['pumpkins', 3.6, -0.9, 0.2]],
  },
};

export const touchesOf = (season: Season, theme: Theme): readonly { recipe: Recipe; dx: number; dz: number; yaw: number }[] =>
  (TOUCHES[season][theme] ?? []).map(([name, dx, dz, yaw = 0]) => ({ recipe: SEASONAL_RECIPES[name], dx, dz, yaw }));

/** Chez le renard, dans le repère de son jardin. */
export const HOME_TOUCHES: Readonly<Record<Season, readonly Pick<Item, 'recipe' | 'x' | 'z' | 'yaw'>[]>> = {
  winter: [{ recipe: SEASONAL_RECIPES.foxman, x: -3.4, z: -5.4, yaw: 0.3 }, { recipe: SEASONAL_RECIPES.sled, x: 11.6, z: 9.4, yaw: 1.2 }],
  spring: [{ recipe: SEASONAL_RECIPES.tulips, x: 12.6, z: 9.7, yaw: 0 }],
  summer: [{ recipe: SEASONAL_RECIPES.sunflowers, x: -14.8, z: -4.6, yaw: Math.PI / 2 }],
  autumn: [{ recipe: SEASONAL_RECIPES.leaves, x: 13.6, z: -8, yaw: 0.4 }, { recipe: SEASONAL_RECIPES.pumpkins, x: 7.6, z: 12.4, yaw: 0.3 }],
};

import { LOG, YARDS } from '../models/nature';
import { APPLE_TREE, ARCH, BANDSTAND, BED, LAKE, MUSHROOMS, PATHS, SANDBOX, SCARECROW, SLIDE, ZEN } from '../models/gardens';
import { hash } from '../core/model';
import type { Point } from '../core/nav';
import { FAR_LOTS, SLOT, type Lot } from './layout';
import { BENCH_RECIPE, BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, LEAF, PROP, REEDS_RECIPE, ROCK_RECIPE, TREE, TREE_RECIPES, TUFT_RECIPE } from './recipes';
import type { Item, Recipe } from './sectors';

export type Theme = 'lake' | 'garden' | 'grove' | 'playground' | 'zen' | 'orchard' | 'bandstand';
/** Dans cet ordre le long d'une rue : deux voisins ne se ressemblent jamais. */
const ROUND: readonly Theme[] = ['lake', 'garden', 'grove', 'playground', 'zen', 'orchard', 'bandstand'];
/** Sur une pente, seulement ce qui se plante : ni bassin, ni dallage. */
const HILLY: readonly Theme[] = ['grove', 'orchard'];
/** Au-delà de cet écart entre deux coins, le terrain est en pente. */
const FLAT = 0.1;
/** Une rue sur cinq est boisée : ses terrains libres se rejoignent en un petit bois, coupé d'un lac. */
const WOODED = 0.2;

const prop = (key: string, model: Recipe['model'], extra: Partial<Recipe> = {}): Recipe => ({ key: `green:${key}`, model, options: PROP, solid: true, ...extra });
const RECIPES = {
  lake: prop('lake', LAKE), paths: prop('paths', PATHS), arch: prop('arch', ARCH), bed: prop('bed', BED), zen: prop('zen', ZEN), sandbox: prop('sandbox', SANDBOX), slide: prop('slide', SLIDE),
  bandstand: prop('bandstand', BANDSTAND, { hides: [2.5, 5] }), scarecrow: prop('scarecrow', SCARECROW), log: prop('log', LOG, { reach: 3 }),
  apple: prop('apple', APPLE_TREE, { options: TREE, solid: [0.6, 3], hides: [1.3, 3.6] }), mushrooms: prop('mushrooms', MUSHROOMS, { options: { voxel: 0.0625 }, solid: undefined, shadow: false, reach: 2 }),
  vegetables: prop('vegetables', YARDS[0]), picnic: prop('picnic', YARDS[1]), swing: prop('swing', YARDS[4]), reeds: { ...REEDS_RECIPE, options: LEAF },
} satisfies Record<string, Recipe>;

export const GREEN_RECIPES: readonly Recipe[] = Object.values(RECIPES);

export interface Soil {
  ground: (x: number, z: number) => number;
  /** Essence des arbres du pâté de maisons. */
  grove: (x: number, z: number) => number;
}

/** Point d'un terrain : `x` le long de la façade, `z` vers la rue, 0 à l'alignement des maisons. */
const spotOn = ({ x, z, yaw }: Lot, dx: number, dz: number): Point => ({ x: x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z: z - dx * Math.sin(yaw) + dz * Math.cos(yaw) });

/** Ce qui pousse là : toujours la même chose au même endroit, tant qu'aucune entreprise n'y vient. */
export function themeOf(lot: Lot, { ground }: Pick<Soil, 'ground'>): Theme {
  const heights = [[-5, 0], [5, 0], [-5, -8], [5, -8], [0, -4]].map(([dx, dz]) => {
    const p = spotOn(lot, dx, dz);
    return ground(p.x, p.z);
  });
  const rank = Math.round(lot.at / SLOT) + (lot.side === 1 ? 0 : 3);
  const draw = hash(lot.street, lot.index >= FAR_LOTS ? 1 : 0, 7);
  if (Math.max(...heights) - Math.min(...heights) > FLAT) return HILLY[rank % 4 === 3 ? 1 : 0];
  if (draw < WOODED) return rank % 4 === 2 ? 'lake' : 'grove';
  return ROUND[(rank + Math.floor(draw * 70)) % ROUND.length];
}

export function greenery(lot: Lot, soil: Soil): Item[] {
  const items: Item[] = [];
  const chance = (salt: number) => hash(lot.index, salt, 11);
  const put = (recipe: Recipe, dx: number, dz: number, { yaw = 0, scale = 1, y = 0 } = {}) => {
    const p = spotOn(lot, dx, dz);
    items.push({ ...p, y: soil.ground(p.x, p.z) + y, yaw: lot.yaw + yaw, scale, recipe });
  };
  const essence = TREE_RECIPES[soil.grove(lot.x, lot.z)];
  const tree = (dx: number, dz: number, salt: number, scale = 0.8) => put(essence, dx, dz, { yaw: chance(salt) * 6, scale: scale + chance(salt + 1) * 0.25 });
  const bush = (dx: number, dz: number, scale = 0.95) => put(BUSH_RECIPE, dx, dz, { yaw: dx + dz, scale });
  /** Fleurs et herbes au hasard, sauf là où `busy` dit non. */
  const meadow = (count: number, busy: (dx: number, dz: number) => boolean) => {
    for (let i = 0; i < count; i++) {
      const [dx, dz] = [(chance(20 + i * 2) - 0.5) * 11, -chance(21 + i * 2) * 8.4];
      if (!busy(dx, dz)) put(i % 3 === 2 ? TUFT_RECIPE : FLOWER_RECIPES[i % FLOWER_RECIPES.length], dx, dz, { yaw: i });
    }
  };
  switch (themeOf(lot, soil)) {
    case 'lake':
      put(RECIPES.lake, 0, -4.6);
      put(RECIPES.reeds, -4.7, -6.6, { y: 0.5 });
      put(RECIPES.reeds, 4.9, -3, { y: 0.5, yaw: 2 });
      put(BENCH_RECIPE, -2.6, -0.4, { yaw: Math.PI });
      tree(5.2, -7.6, 1);
      tree(-5.4, -2.2, 3, 0.65);
      bush(4.6, -0.7);
      put(ROCK_RECIPE, 2.4, -7.9, { yaw: 1, scale: 0.7 });
      meadow(22, (dx, dz) => (dx / 5.4) ** 2 + ((dz + 4.5) / 3.7) ** 2 < 1);
      break;
    case 'garden':
      put(RECIPES.paths, 0, -4.2);
      put(RECIPES.arch, 0, -0.4);
      for (const [i, [dx, dz]] of [[-3.2, -2.1], [3.2, -2.1], [-3.2, -6.4], [3.2, -6.4]].entries()) {
        put(RECIPES.bed, dx, dz);
        if (i % 3 === 0) for (const k of [-0.7, 0.7]) put(HYDRANGEA_RECIPE, dx + k, dz, { y: 0.35, yaw: k, scale: 0.9 });
        else for (const k of [-0.9, -0.3, 0.3, 0.9]) for (const d of [-0.5, 0.4]) put(FLOWER_RECIPES[(i + (d > 0 ? 1 : 0)) % 3], dx + k, dz + d, { y: 0.35, scale: 1.6 });
      }
      put(BENCH_RECIPE, 0, -8.5);
      bush(-5.4, -4.2, 1.05);
      bush(5.4, -4.2, 1.05);
      break;
    case 'grove': {
      const trunks = [[-4.4, -1.4], [-1, -2.6], [2.8, -1.2], [-3.2, -5.2], [1.1, -5.6], [4.7, -4.3], [-5.3, -8.2], [-1.2, -8.3], [3.4, -8.1]];
      trunks.forEach(([dx, dz], i) => tree(dx + (chance(60 + i) - 0.5) * 1.1, dz + (chance(70 + i) - 0.5), i * 2, 0.72));
      put(RECIPES.log, 1.1, -3.6, { yaw: chance(5) * 3 });
      put(RECIPES.mushrooms, -2.6, -3.7);
      put(RECIPES.mushrooms, 3.2, -6.3, { yaw: 2 });
      bush(5.4, -1.8);
      bush(-5.4, -4);
      put(ROCK_RECIPE, 0.2, -0.9, { scale: 0.6, yaw: 2 });
      meadow(18, () => false);
      break;
    }
    case 'playground':
      put(RECIPES.sandbox, -3.4, -2.4);
      put(RECIPES.slide, 3.6, -5.2);
      put(RECIPES.swing, -2.8, -6.8);
      put(BENCH_RECIPE, 1.2, -0.5, { yaw: Math.PI });
      tree(5.3, -1.1, 1, 0.7);
      tree(0.7, -8.2, 3, 0.7);
      bush(-5.6, -4.8);
      meadow(12, (dx, dz) => (dx < -1 && dz > -4.4) || (dx > 2.4 && dz < -2.4 && dz > -7.4));
      break;
    case 'zen':
      put(RECIPES.zen, 0, -4.2);
      // Partout ailleurs, l'essence du quartier ; ici, toujours un cerisier.
      put(TREE_RECIPES[2], 5.3, -7.9, { yaw: chance(1) * 6, scale: 0.85 });
      put(TREE_RECIPES[2], -5.4, -7.9, { yaw: chance(2) * 6, scale: 0.7 });
      put(BENCH_RECIPE, 0, -8.3);
      bush(-5.4, -1, 0.85);
      bush(5.4, -1.2, 0.85);
      break;
    case 'orchard':
      for (const dx of [-4.3, 0, 4.3]) put(RECIPES.apple, dx, -7.2, { yaw: chance(dx + 9) * 6, scale: 0.9 + chance(dx + 19) * 0.15 });
      for (const dx of [-4.6, 4.6]) put(RECIPES.apple, dx, -2.4, { yaw: chance(dx + 29) * 6, scale: 0.85 });
      put(RECIPES.vegetables, 0, -2.7, { scale: 0.95 });
      put(RECIPES.scarecrow, 0, -4.9);
      meadow(10, (dx, dz) => Math.abs(dx) < 3 && dz > -4.6);
      break;
    case 'bandstand':
      put(RECIPES.bandstand, 0, -4.6);
      put(RECIPES.picnic, -4.6, -1.9, { yaw: 0.4, scale: 0.85 });
      tree(5.2, -7.8, 1, 0.75);
      tree(-5.2, -7.9, 3, 0.75);
      bush(4.9, -1);
      put(HYDRANGEA_RECIPE, 1.9, -1.2);
      put(HYDRANGEA_RECIPE, -1.9, -1.2, { yaw: 1 });
      meadow(26, (dx, dz) => Math.hypot(dx, dz + 4.6) < 3.1 || (dx < -2.8 && dz > -3.6));
      break;
  }
  return items;
}

import { hash } from '../core/model';
import type { Point } from '../core/nav';
import { APPLE_TREE, ARCH, BANDSTAND, BED, LAKE, MUSHROOMS, PATHS, SANDBOX, SCARECROW, SLIDE, ZEN } from '../models/gardens';
import { LOG, YARDS } from '../models/nature';
import type { Season } from '../season';
import { FAR_LOTS, SLOT, type Lot } from './layout';
import { BENCH_RECIPE, BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, LEAF, PROP, REEDS_RECIPE, ROCK_RECIPE, SWEPT, TREE, TREE_RECIPES, TUFT_RECIPE } from './recipes';
import { touchesOf } from './seasonal';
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
  lake: prop('lake', LAKE, { options: SWEPT }), paths: prop('paths', PATHS), arch: prop('arch', ARCH), bed: prop('bed', BED), zen: prop('zen', ZEN), sandbox: prop('sandbox', SANDBOX), slide: prop('slide', SLIDE),
  bandstand: prop('bandstand', BANDSTAND, { hides: [2.5, 5] }), scarecrow: prop('scarecrow', SCARECROW), log: prop('log', LOG, { reach: 3 }),
  apple: prop('apple', APPLE_TREE, { options: TREE, solid: [0.6, 3], hides: [1.3, 3.6] }), mushrooms: prop('mushrooms', MUSHROOMS, { options: { voxel: 0.0625 }, solid: undefined, shadow: false, reach: 2 }),
  vegetables: prop('vegetables', YARDS[0]), picnic: prop('picnic', YARDS[1]), swing: prop('swing', YARDS[4]), reeds: { ...REEDS_RECIPE, options: LEAF },
} satisfies Record<string, Recipe>;

export const GREEN_RECIPES: readonly Recipe[] = Object.values(RECIPES);

interface Soil {
  ground: (x: number, z: number) => number;
  /** Essence des arbres du pâté de maisons. */
  grove: (x: number, z: number) => number;
  season?: Season;
}

/** De quoi situer un terrain, et le distinguer de ses voisins. */
type Plot = Pick<Lot, 'x' | 'z' | 'yaw' | 'index'>;

/** Point d'un terrain : `x` le long de la façade, `z` vers la rue, 0 à l'alignement des maisons. */
const spotOn = ({ x, z, yaw }: Plot, dx: number, dz: number): Point => ({ x: x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z: z - dx * Math.sin(yaw) + dz * Math.cos(yaw) });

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

/** De quoi planter un terrain, dans son propre repère. */
class Patch {
  readonly items: Item[] = [];
  private readonly lot: Plot;
  private readonly soil: Soil;

  constructor(lot: Plot, soil: Soil) {
    this.lot = lot;
    this.soil = soil;
  }

  /** Toujours le même tirage pour ce terrain. */
  chance(salt: number): number {
    return hash(this.lot.index, salt, 11);
  }

  put(recipe: Recipe, dx: number, dz: number, { yaw = 0, scale = 1, y = 0 } = {}): void {
    const p = spotOn(this.lot, dx, dz);
    this.items.push({ ...p, y: this.soil.ground(p.x, p.z) + y, yaw: this.lot.yaw + yaw, scale, recipe });
  }

  tree(dx: number, dz: number, salt: number, scale = 0.8): void {
    const { x, z } = this.lot;
    this.put(TREE_RECIPES[this.soil.grove(x, z)], dx, dz, { yaw: this.chance(salt) * 6, scale: scale + this.chance(salt + 1) * 0.25 });
  }

  bush(dx: number, dz: number, scale = 0.95): void {
    this.put(BUSH_RECIPE, dx, dz, { yaw: dx + dz, scale });
  }

  /** Fleurs et herbes au hasard, sauf là où `busy` dit non. */
  meadow(count: number, busy: (dx: number, dz: number) => boolean = () => false): void {
    for (let i = 0; i < count; i++) {
      const [dx, dz] = [(this.chance(20 + i * 2) - 0.5) * 11, -this.chance(21 + i * 2) * 8.4];
      if (!busy(dx, dz)) this.put(i % 3 === 2 ? TUFT_RECIPE : FLOWER_RECIPES[i % FLOWER_RECIPES.length], dx, dz, { yaw: i });
    }
  }
}

const PLANTING: Readonly<Record<Theme, (patch: Patch) => void>> = {
  lake: (patch) => {
    patch.put(RECIPES.lake, 0, -4.6);
    patch.put(RECIPES.reeds, -4.7, -6.6, { y: 0.5 });
    patch.put(RECIPES.reeds, 4.9, -3, { y: 0.5, yaw: 2 });
    patch.put(BENCH_RECIPE, -2.6, -0.4, { yaw: Math.PI });
    patch.tree(5.2, -7.6, 1);
    patch.tree(-5.4, -2.2, 3, 0.65);
    patch.bush(4.6, -0.7);
    patch.put(ROCK_RECIPE, 2.4, -7.9, { yaw: 1, scale: 0.7 });
    patch.meadow(22, (dx, dz) => (dx / 5.4) ** 2 + ((dz + 4.5) / 3.7) ** 2 < 1);
  },
  garden: (patch) => {
    patch.put(RECIPES.paths, 0, -4.2);
    patch.put(RECIPES.arch, 0, -0.4);
    for (const [i, [dx, dz]] of [[-3.2, -2.1], [3.2, -2.1], [-3.2, -6.4], [3.2, -6.4]].entries()) {
      patch.put(RECIPES.bed, dx, dz);
      if (i % 3 === 0) for (const k of [-0.7, 0.7]) patch.put(HYDRANGEA_RECIPE, dx + k, dz, { y: 0.35, yaw: k, scale: 0.9 });
      else for (const k of [-0.9, -0.3, 0.3, 0.9]) for (const d of [-0.5, 0.4]) patch.put(FLOWER_RECIPES[(i + (d > 0 ? 1 : 0)) % 3], dx + k, dz + d, { y: 0.35, scale: 1.6 });
    }
    patch.put(BENCH_RECIPE, 0, -8.5);
    patch.bush(-5.4, -4.2, 1.05);
    patch.bush(5.4, -4.2, 1.05);
  },
  grove: (patch) => {
    const trunks = [[-4.4, -1.4], [-1, -2.6], [2.8, -1.2], [-3.2, -5.2], [1.1, -5.6], [4.7, -4.3], [-5.3, -8.2], [-1.2, -8.3], [3.4, -8.1]];
    trunks.forEach(([dx, dz], i) => patch.tree(dx + (patch.chance(60 + i) - 0.5) * 1.1, dz + (patch.chance(70 + i) - 0.5), i * 2, 0.72));
    patch.put(RECIPES.log, 1.1, -3.6, { yaw: patch.chance(5) * 3 });
    patch.put(RECIPES.mushrooms, -2.6, -3.7);
    patch.put(RECIPES.mushrooms, 3.2, -6.3, { yaw: 2 });
    patch.bush(5.4, -1.8);
    patch.bush(-5.4, -4);
    patch.put(ROCK_RECIPE, 0.2, -0.9, { scale: 0.6, yaw: 2 });
    patch.meadow(18);
  },
  playground: (patch) => {
    patch.put(RECIPES.sandbox, -3.4, -2.4);
    patch.put(RECIPES.slide, 3.6, -5.2);
    patch.put(RECIPES.swing, -2.8, -6.8);
    patch.put(BENCH_RECIPE, 1.2, -0.5, { yaw: Math.PI });
    patch.tree(5.3, -1.1, 1, 0.7);
    patch.tree(0.7, -8.2, 3, 0.7);
    patch.bush(-5.6, -4.8);
    patch.meadow(12, (dx, dz) => (dx < -1 && dz > -4.4) || (dx > 2.4 && dz < -2.4 && dz > -7.4));
  },
  zen: (patch) => {
    patch.put(RECIPES.zen, 0, -4.2);
    // Partout ailleurs, l'essence du quartier ; ici, toujours un cerisier.
    patch.put(TREE_RECIPES[2], 5.3, -7.9, { yaw: patch.chance(1) * 6, scale: 0.85 });
    patch.put(TREE_RECIPES[2], -5.4, -7.9, { yaw: patch.chance(2) * 6, scale: 0.7 });
    patch.put(BENCH_RECIPE, 0, -8.3);
    patch.bush(-5.4, -1, 0.85);
    patch.bush(5.4, -1.2, 0.85);
  },
  orchard: (patch) => {
    for (const dx of [-4.3, 0, 4.3]) patch.put(RECIPES.apple, dx, -7.2, { yaw: patch.chance(dx + 9) * 6, scale: 0.9 + patch.chance(dx + 19) * 0.15 });
    for (const dx of [-4.6, 4.6]) patch.put(RECIPES.apple, dx, -2.4, { yaw: patch.chance(dx + 29) * 6, scale: 0.85 });
    patch.put(RECIPES.vegetables, 0, -2.7, { scale: 0.95 });
    patch.put(RECIPES.scarecrow, 0, -4.9);
    patch.meadow(10, (dx, dz) => Math.abs(dx) < 3 && dz > -4.6);
  },
  bandstand: (patch) => {
    patch.put(RECIPES.bandstand, 0, -4.6);
    patch.put(RECIPES.picnic, -4.6, -1.9, { yaw: 0.4, scale: 0.85 });
    patch.tree(5.2, -7.8, 1, 0.75);
    patch.tree(-5.2, -7.9, 3, 0.75);
    patch.bush(4.9, -1);
    patch.put(HYDRANGEA_RECIPE, 1.9, -1.2);
    patch.put(HYDRANGEA_RECIPE, -1.9, -1.2, { yaw: 1 });
    patch.meadow(26, (dx, dz) => Math.hypot(dx, dz + 4.6) < 3.1 || (dx < -2.8 && dz > -3.6));
  },
};

/** L'espace vert d'un terrain sans entreprise. */
export const greenery = (lot: Lot, soil: Soil): Item[] => garden(themeOf(lot, soil), lot, soil);

export function garden(theme: Theme, plot: Plot, soil: Soil): Item[] {
  const patch = new Patch(plot, soil);
  PLANTING[theme](patch);
  for (const { recipe, dx, dz, yaw } of touchesOf(soil.season ?? 'summer', theme)) patch.put(recipe, dx, dz, { yaw });
  return patch.items;
}

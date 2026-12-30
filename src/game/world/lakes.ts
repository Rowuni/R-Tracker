import { DUCKS, JETTY, ROWBOAT, SWAN, WILLOW } from '../models/gardens';
import { LILY } from '../models/nature';
import { hash, type Model } from '../core/model';
import { WATER_LEVEL, type Point } from './layout';
import { BENCH_RECIPE, BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, PROP, REEDS_RECIPE, ROCK_RECIPE, TREE, TREE_RECIPES } from './recipes';
import type { Item, Recipe } from './sectors';
import type { Basin } from './terrain';

const prop = (key: string, model: Model, extra: Partial<Recipe> = {}): Recipe => ({ key: `lake:${key}`, model, options: PROP, solid: true, ...extra });
const afloat = { options: { ...PROP, motion: 'bob' as const } };
const RECIPES = {
  willow: prop('willow', WILLOW, { options: TREE, solid: [0.8, 3], hides: [1.7, 4.6] }), jetty: prop('jetty', JETTY), boat: prop('boat', ROWBOAT, afloat), swan: prop('swan', SWAN, { ...afloat, reach: 3 }), ducks: prop('ducks', DUCKS, { ...afloat, solid: undefined, reach: 3 }), lily: prop('lily', LILY, { solid: undefined, reach: 3 }),
};

export const LAKE_RECIPES: readonly Recipe[] = Object.values(RECIPES);

interface Banks {
  /** Mètres à l'intérieur du rivage ; négatif sur la rive. */
  lake: (x: number, z: number) => number;
  ground: (x: number, z: number) => number;
}

/** Un lac au milieu d'une grande cour, avec un îlot s'il est vaste. */
export function lakeside({ x: cx, z: cz, reach, island }: Basin, { lake, ground }: Banks): Item[] {
  const items: Item[] = [];
  const put = (recipe: Recipe, { x, z }: Point, yaw = 0, { y = ground(x, z), scale = 1 } = {}) => items.push({ recipe, x, z, yaw, y, scale });
  const draw = (salt: number) => hash(cx * 0.37, cz * 0.53, salt);
  /** Point de cette direction, à tant de mètres du rivage : vers l'eau si c'est positif. */
  const from = (angle: number, inward: number): Point | null => {
    let radius = 4;
    while (radius < 90 && lake(cx + Math.sin(angle) * radius, cz + Math.cos(angle) * radius) > 0) radius += 0.5;
    const r = radius - inward;
    return radius >= 90 || r < 3 ? null : { x: cx + Math.sin(angle) * r, z: cz + Math.cos(angle) * r };
  };
  const count = Math.max(16, Math.round(reach * 1.6));
  const landing = Math.floor(draw(1) * count);
  for (let k = 0; k < count; k++) {
    const angle = ((k + draw(k + 20) * 0.4) / count) * Math.PI * 2;
    if (k === landing) {
      const [deck, boat] = [from(angle, 2.6), from(angle + 0.02, 4.4)];
      if (deck) put(RECIPES.jetty, deck, angle + Math.PI, { y: 0 });
      if (boat) put(RECIPES.boat, { x: boat.x + Math.cos(angle) * 2, z: boat.z - Math.sin(angle) * 2 }, angle + 0.15, { y: WATER_LEVEL + 0.1 });
      continue;
    }
    // Rien ne gêne l'accès au ponton.
    if (Math.abs(k - landing) === 1) continue;
    const kind = (k + Math.floor(draw(2) * 7)) % 7;
    const at = (inward: number) => from(angle, inward);
    const add = (recipe: Recipe, inward: number, yaw = angle, options = {}) => { const p = at(inward); if (p) put(recipe, p, yaw, options); };
    if (kind === 0 || kind === 4) add(RECIPES.willow, -2.6, k, { scale: 0.9 + draw(k) * 0.3 });
    else if (kind === 1) add(BENCH_RECIPE, -2.3, angle + Math.PI);
    else if (kind === 2) add(ROCK_RECIPE, -0.6, k, { scale: 0.7 + draw(k) * 0.5 });
    else if (kind === 3) add(HYDRANGEA_RECIPE, -2, k);
    else if (kind === 5) add(BUSH_RECIPE, -2.4, k);
    else for (const [across, out] of [[-0.6, -1.6], [0, -2.1], [0.6, -1.7]]) { const p = at(out); if (p) put(FLOWER_RECIPES[k % 3], { x: p.x + across * Math.cos(angle), z: p.z - across * Math.sin(angle) }, k, { scale: 1.3 }); }
    if (kind % 2 === 0) add(REEDS_RECIPE, 1, k, { y: -0.55 });
    if (kind % 3 === 1) for (const inward of [3, 4.4]) { const p = from(angle + inward * 0.03, inward); if (p) put(RECIPES.lily, p, k + inward, { y: WATER_LEVEL }); }
  }
  // Des oiseaux au large, entre la rive et l'îlot.
  for (const [i, recipe] of [RECIPES.swan, RECIPES.swan, RECIPES.ducks].entries()) {
    const angle = draw(5) * 6 + i * (i === 1 ? 0.25 : 1.9);
    const p = from(angle, 5 + i * 0.8);
    if (p) put(recipe, p, angle + 1.3 + i * 0.4, { y: WATER_LEVEL });
  }
  if (island) {
    put(TREE_RECIPES[2], { x: cx, z: cz }, draw(6) * 6, { scale: 1.1 });
    for (const a of [0.6, 2.7, 4.8]) put(HYDRANGEA_RECIPE, { x: cx + Math.sin(a) * 2.1, z: cz + Math.cos(a) * 2.1 }, a);
  }
  return items;
}

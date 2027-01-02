import { hash, type Model } from '../core/model';
import { DUCKS, JETTY, ROWBOAT, SWAN, WILLOW } from '../models/gardens';
import { LILY } from '../models/nature';
import { WATER_LEVEL, type Point } from './layout';
import { BENCH_RECIPE, BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, PROP, REEDS_RECIPE, ROCK_RECIPE, TREE, TREE_RECIPES } from './recipes';
import { SEASONAL_RECIPES } from './seasonal';
import type { Item, Recipe } from './sectors';
import type { Basin } from './terrain';

const prop = (key: string, model: Model, extra: Partial<Recipe> = {}): Recipe => ({ key: `lake:${key}`, model, options: PROP, solid: true, ...extra });
const afloat = { options: { ...PROP, motion: 'bob' as const } };
const RECIPES = {
  willow: prop('willow', WILLOW, { options: TREE, solid: [0.8, 3], hides: [1.7, 4.6] }), jetty: prop('jetty', JETTY), boat: prop('boat', ROWBOAT, afloat), stuck: prop('stuck', ROWBOAT), swan: prop('swan', SWAN, { ...afloat, reach: 3 }), ducks: prop('ducks', DUCKS, { ...afloat, solid: undefined, reach: 3 }), lily: prop('lily', LILY, { solid: undefined, reach: 3 }),
};

export const LAKE_RECIPES: readonly Recipe[] = Object.values(RECIPES);

interface Banks {
  /** Mètres à l'intérieur du rivage ; négatif sur la rive. */
  lake: (x: number, z: number) => number;
  ground: (x: number, z: number) => number;
  /** Pris par la glace : ni oiseaux d'eau, ni nénuphars. */
  frozen?: boolean;
}

type Shift = Partial<Pick<Item, 'y' | 'scale'>>;

/** Les bords d'un lac, vus de son milieu : une direction, puis tant de mètres du rivage. */
class Shore {
  readonly items: Item[] = [];
  private readonly center: Point;
  private readonly banks: Banks;

  constructor({ x, z }: Basin, banks: Banks) {
    this.center = { x, z };
    this.banks = banks;
  }

  draw(salt: number): number {
    return hash(this.center.x * 0.37, this.center.z * 0.53, salt);
  }

  put(recipe: Recipe, { x, z }: Point, yaw = 0, { y = this.banks.ground(x, z), scale = 1 }: Shift = {}): void {
    this.items.push({ recipe, x, z, yaw, y, scale });
  }

  /** `inward` : vers l'eau si c'est positif. */
  at(angle: number, inward: number): Point | null {
    const { x, z } = this.center;
    let radius = 4;
    while (radius < 90 && this.banks.lake(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius) > 0) radius += 0.5;
    const r = radius - inward;
    return radius >= 90 || r < 3 ? null : { x: x + Math.sin(angle) * r, z: z + Math.cos(angle) * r };
  }

  add(recipe: Recipe, angle: number, inward: number, yaw: number, shift?: Shift): void {
    const p = this.at(angle, inward);
    if (p) this.put(recipe, p, yaw, shift);
  }
}

function landing(shore: Shore, angle: number, frozen: boolean): void {
  shore.add(RECIPES.jetty, angle, 2.6, angle + Math.PI, { y: 0 });
  const boat = shore.at(angle + 0.02, 4.4);
  if (boat) shore.put(frozen ? RECIPES.stuck : RECIPES.boat, { x: boat.x + Math.cos(angle) * 2, z: boat.z - Math.sin(angle) * 2 }, angle + 0.15, { y: WATER_LEVEL + (frozen ? 0.4 : 0.1) });
}

function flowers(shore: Shore, angle: number, k: number): void {
  for (const [across, inward] of [[-0.6, -1.6], [0, -2.1], [0.6, -1.7]]) {
    const p = shore.at(angle, inward);
    if (p) shore.put(FLOWER_RECIPES[k % 3], { x: p.x + across * Math.cos(angle), z: p.z - across * Math.sin(angle) }, k, { scale: 1.3 });
  }
}

type Planting = (shore: Shore, angle: number, k: number) => void;
const willow: Planting = (shore, angle, k) => shore.add(RECIPES.willow, angle, -2.6, k, { scale: 0.9 + shore.draw(k) * 0.3 });
/** Ce qui se succède le long de la rive. */
const ROUND: readonly Planting[] = [
  willow,
  (shore, angle) => shore.add(BENCH_RECIPE, angle, -2.3, angle + Math.PI),
  (shore, angle, k) => shore.add(ROCK_RECIPE, angle, -0.6, k, { scale: 0.7 + shore.draw(k) * 0.5 }),
  (shore, angle, k) => shore.add(HYDRANGEA_RECIPE, angle, -2, k),
  willow,
  (shore, angle, k) => shore.add(BUSH_RECIPE, angle, -2.4, k),
  flowers,
];

/** Des oiseaux au large, entre la rive et l'îlot. */
function birds(shore: Shore): void {
  for (const [i, recipe] of [RECIPES.swan, RECIPES.swan, RECIPES.ducks].entries()) {
    const angle = shore.draw(5) * 6 + i * (i === 1 ? 0.25 : 1.9);
    shore.add(recipe, angle, 5 + i * 0.8, angle + 1.3 + i * 0.4, { y: WATER_LEVEL });
  }
}

/** L'hiver, des manchots ont pris la place des cygnes. */
function skaters(shore: Shore): void {
  for (let i = 0; i < 4; i++) {
    const angle = shore.draw(5) * 6 + (i < 3 ? i * 0.16 : 2.4);
    shore.add(SEASONAL_RECIPES.penguin, angle, 5 + (i % 2) * 1.1, angle + i * 1.7);
  }
}

function islet(shore: Shore, { x, z }: Point): void {
  shore.put(TREE_RECIPES[2], { x, z }, shore.draw(6) * 6, { scale: 1.1 });
  for (const a of [0.6, 2.7, 4.8]) shore.put(HYDRANGEA_RECIPE, { x: x + Math.sin(a) * 2.1, z: z + Math.cos(a) * 2.1 }, a);
}

/** Un lac au milieu d'une grande cour, avec un îlot s'il est vaste. */
export function lakeside(basin: Basin, banks: Banks): Item[] {
  const shore = new Shore(basin, banks);
  const { frozen = false } = banks;
  const count = Math.max(16, Math.round(basin.reach * 1.6));
  const pier = Math.floor(shore.draw(1) * count);
  const first = Math.floor(shore.draw(2) * ROUND.length);
  for (let k = 0; k < count; k++) {
    const angle = ((k + shore.draw(k + 20) * 0.4) / count) * Math.PI * 2;
    if (k === pier) landing(shore, angle, frozen);
    // Rien ne gêne l'accès au ponton.
    if (Math.abs(k - pier) <= 1) continue;
    const kind = (k + first) % ROUND.length;
    ROUND[kind](shore, angle, k);
    if (kind % 2 === 0) shore.add(REEDS_RECIPE, angle, 1, k, { y: -0.55 });
    if (kind % 3 === 1 && !frozen) for (const inward of [3, 4.4]) shore.add(RECIPES.lily, angle + inward * 0.03, inward, k + inward, { y: WATER_LEVEL });
  }
  if (frozen) skaters(shore);
  else birds(shore);
  if (basin.island) islet(shore, basin);
  return shore.items;
}

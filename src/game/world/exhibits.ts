import { Box3, Vector3 } from 'three';
import { textModel } from '../core/bitmap';
import { matrixOf } from '../core/mesh-data';
import { box, type Model } from '../core/model';
import { PROPS, propAt, type PropId } from '../models/brand-props';
import { BUS } from '../models/bus';
import { GRAPES } from '../models/characters';
import {
  BARREL, BOLLARD, BRIDGE_NOTICE, BRIDGE_RAIL, BUOY, CAMPFIRE, CARGO, CRANE, CRATE, FENCE, GAPS, KIOSK, LIGHTHOUSE, MAILBOX, STALL, TENT, WAREHOUSE, WHEEL_RIM, WHEEL_STAND, YARDS,
  bridgeBarrier, bridgeGate, containers, flowerbed, gondola, sailboat,
} from '../models/nature';
import { BEACH_RECIPES } from './beach';
import { GREEN_RECIPES } from './greens';
import { HUB_RECIPES } from './hub/recipes';
import type { Lab } from './lab';
import { LAKE_RECIPES } from './lakes';
import { BENCH_RECIPE, BUSH_RECIPE, BUS_STOP_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, LAMP_RECIPE, LARGE, PALM_RECIPE, PROP, REEDS_RECIPE, ROCK_RECIPE, TREE_RECIPES, TUFT_RECIPE } from './recipes';
import { SEASONAL_RECIPES } from './seasonal';
import type { Item, Recipe } from './sectors';

/** Décors qui n'existent qu'à un endroit de la ville. */
const large = (key: string, model: Model): Recipe => ({ key: `lab:${key}`, model, options: LARGE, solid: true });
const small = (key: string, model: Model): Recipe => ({ key: `lab:${key}`, model, options: PROP, solid: true });
const TOWN: readonly Recipe[] = [
  BUS_STOP_RECIPE, small('bus', BUS), small('stall', STALL), small('kiosk', KIOSK), small('mailbox', MAILBOX), small('fence', FENCE), small('campfire', CAMPFIRE), small('tent', TENT), small('grapes', GRAPES), large('flowerbed', flowerbed(9, 10)),
  ...GAPS.map((model, i) => small(`gap:${i}`, model)), ...YARDS.map((model, i) => small(`yard:${i}`, model)),
];
const HARBOUR: readonly Recipe[] = [
  small('crate', CRATE), small('barrel', BARREL), small('buoy', BUOY), small('bollard', BOLLARD), small('sailboat', sailboat(0xd9655b)), small('gondola', gondola(0x4a8fbf)), small('bridge-rail', BRIDGE_RAIL), small('bridge-notice', BRIDGE_NOTICE),
  large('bridge-barrier', bridgeBarrier(11)), large('bridge-gate', bridgeGate(12.5)), large('containers', containers([[0, 2], [1], [3, 5]])), large('lighthouse', LIGHTHOUSE), large('warehouse', WAREHOUSE), large('wheel-stand', WHEEL_STAND), large('wheel-rim', WHEEL_RIM), large('crane', CRANE), large('cargo', CARGO),
];
const PLANTS: readonly Recipe[] = [...TREE_RECIPES, PALM_RECIPE, BUSH_RECIPE, HYDRANGEA_RECIPE, ROCK_RECIPE, TUFT_RECIPE, ...FLOWER_RECIPES, REEDS_RECIPE, BENCH_RECIPE, LAMP_RECIPE];
/** Enseignes en relief posées sur les toits des entreprises connues. */
const SIGNS: readonly Recipe[] = (Object.keys(PROPS) as PropId[]).map((id) => large(`sign:${id}`, propAt(id, { wall: 0xf3f3f3, accent: 0x2f6fd8, second: 0xf2a03d }, [0, 0, 0])));

/** Chaque rangée commence par une sorte de décor. */
export const EXHIBITS: readonly (readonly Recipe[])[] = [PLANTS, HUB_RECIPES, GREEN_RECIPES, LAKE_RECIPES, Object.values(SEASONAL_RECIPES), BEACH_RECIPES, TOWN, SIGNS, HARBOUR];

const BOARD = 0x2b3347;
/** Le nom de code d'un objet, au ras du sol : celui à donner quand quelque chose cloche. */
export const labelOf = (name: string): Recipe => {
  const width = name.length * 0.34 + 0.3;
  return { key: `label:${name}`, options: { voxel: 0.0625 }, shadow: false, reach: 2, model: [box(0, 0, 0, width, 0.75, 0.125, BOARD), ...textModel([name], 0.0625, 0xfff1d6).map((p) => ({ ...p, at: [p.at[0], p.at[1] + 0.15, p.at[2] + 0.0625] as const }))] };
};

export function extentOf(model: Model): Box3 {
  const [whole, corner] = [new Box3(), new Vector3()];
  for (const prim of model) {
    if (prim.cut) continue;
    const matrix = matrixOf(prim);
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) whole.expandByPoint(corner.set(x, y, z).applyMatrix4(matrix));
  }
  return whole;
}

const [GAP, AISLE] = [1.6, 3.2];
/** Range les décors dans le champ, de gauche à droite puis vers la mer, chacun derrière son nom. */
export function exhibitItems({ field }: Pick<Lab, 'field'>): Item[] {
  const items: Item[] = [];
  const shown = new Set<string>();
  const [west, east] = [field.x - field.w / 2, field.x + field.w / 2];
  let north = field.z - field.d / 2;
  for (const family of EXHIBITS) {
    const pieces = family.filter(({ key }) => !shown.has(key) && shown.add(key)).map((recipe) => {
      const { min, max } = extentOf(recipe.model);
      return { recipe, min, max, width: Math.max(max.x - min.x, recipe.key.length * 0.34 + 0.3), depth: max.z - min.z };
    }).sort((a, b) => a.depth - b.depth);
    let [x, row] = [west, 0];
    for (const { recipe, min, max, width, depth } of pieces) {
      if (x + width > east) {
        north += row + AISLE;
        [x, row] = [west, 0];
      }
      // Ce qui flotte ou s'enterre d'habitude est posé sur l'herbe, pour être vu en entier.
      items.push({ recipe, x: x + width / 2 - (min.x + max.x) / 2, z: north - min.z, y: min.y < -0.7 ? -min.y : 0 }, { recipe: labelOf(recipe.key), x: x + width / 2, z: north + depth + 0.7 });
      x += width + GAP;
      row = Math.max(row, depth + 0.8);
    }
    north += row + AISLE;
  }
  return items;
}

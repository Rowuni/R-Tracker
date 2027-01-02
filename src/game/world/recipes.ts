import type { KitOptions } from '../core/kit';
import { CARS, parkedCar } from '../models/cars';
import { BENCH, BUSH, BUS_STOP, HYDRANGEA, LAMP, PALM, REEDS, ROCK, TREES, TUFT, flower } from '../models/nature';
import type { Recipe } from './sectors';

export const PROP: KitOptions = { voxel: 0.125 };
/** Déneigé : un tapis, une dalle, une allée. */
export const SWEPT: KitOptions = { voxel: 0.125, sheltered: true };
export const LARGE: KitOptions = { voxel: 0.25 };
export const TREE: KitOptions = { voxel: 0.25, distant: 0.5, motion: 'sway' };
export const LEAF: KitOptions = { voxel: 0.125, motion: 'sway' };
export const FROND: KitOptions = { voxel: 0.1875, motion: 'sway' };

/** Ce qui pousse et se répète partout en ville. */
export const TREE_RECIPES: readonly Recipe[] = TREES.map((model, i) => ({ key: `tree:${i}`, model, options: TREE, solid: [0.7, 3], hides: [1.4, 4.2] }));
export const PALM_RECIPE: Recipe = { key: 'palm', model: PALM, options: FROND, solid: [0.5, 3] };
export const BUSH_RECIPE: Recipe = { key: 'bush', model: BUSH, options: LEAF, solid: true, soft: true, reach: 3 };
export const HYDRANGEA_RECIPE: Recipe = { key: 'hydrangea', model: HYDRANGEA, options: LEAF, solid: true, soft: true };
export const ROCK_RECIPE: Recipe = { key: 'rock', model: ROCK, options: { voxel: 0.1875 }, solid: true, reach: 3 };
export const TUFT_RECIPE: Recipe = { key: 'tuft', model: TUFT, options: { voxel: 0.0625, motion: 'sway' }, shadow: false, reach: 2 };
export const FLOWER_RECIPES: readonly Recipe[] = [0xff8fab, 0xffd166, 0xffffff].map((color, i) => ({ key: `flower:${i}`, model: flower(color), options: { voxel: 0.0625, motion: 'sway' }, shadow: false, reach: 2 }));
export const REEDS_RECIPE: Recipe = { key: 'reeds', model: REEDS, options: LEAF };
export const BENCH_RECIPE: Recipe = { key: 'bench', model: BENCH, options: PROP, solid: true };
/** Des cubes fins : le dessin du bus doit se lire. */
export const BUS_STOP_RECIPE: Recipe = { key: 'bus-stop', model: BUS_STOP, options: { voxel: 0.0625 }, solid: true };
export const LAMP_RECIPE: Recipe = { key: 'lamp', model: LAMP, options: PROP, solid: [0.4, 3.5] };
export const CAR_RECIPES: readonly Recipe[] = CARS.map((car, i) => ({ key: `car:${i}`, model: parkedCar(car), options: { voxel: car.voxel }, solid: true, reach: 4 }));

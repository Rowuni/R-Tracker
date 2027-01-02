import { hash } from '../../core/model';
import { APPLE_TREE, ROWBOAT, SCARECROW } from '../../models/gardens';
import { BORDER, DECK, DRIVEWAY, FIRE_PIT, FLAGSTONE, GARAGE, GARAGE_MODEL, GATE, HAMMOCK, HEDGE, LOUNGER, PICKET, POOL, TREEHOUSE } from '../../models/home';
import { YARDS } from '../../models/nature';
import { festoon } from '../../models/plaza';
import type { Season } from '../../season';
import { BOULEVARD, HOME_GROUNDS, HOME_LANE, ROAD, WATER_LEVEL, doorstep, type Point } from '../layout';
import { BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, LARGE, PALM_RECIPE, ROCK_RECIPE, SWEPT, TREE } from '../recipes';
import { HOME_TOUCHES } from '../seasonal';
import { Placer, RACK, onRack, prop, type Furnishing } from './rack';

/** Le jardin se dessine autour de son milieu, l'entrée vers +z ; la façade regarde la ville, au nord. */
const TURN = Math.PI;
/** Du jardin à la ville, et retour : un demi-tour autour de son milieu. */
const turned = ({ x, z }: Point): Point => ({ x: HOME_GROUNDS.x - x, z: HOME_GROUNDS.z - z });

const GARAGE_DOOR: Point = { x: -9.2, z: 10.4 };
export const GARAGE_SITE = { ...turned(GARAGE_DOOR), yaw: TURN } as const;
/** Là où dort la voiture, là où l'on s'arrête pour la ranger, et là où elle ressort. */
export const GARAGE_BAY: Point = doorstep(GARAGE_SITE.x, GARAGE_SITE.z, TURN, 0.4 - GARAGE.depth / 2);
export const GARAGE_STOP: Point = doorstep(GARAGE_SITE.x, GARAGE_SITE.z, TURN, 2.2);

/** En sortant du garage : sur la file de droite, vers la place. */
export const GARAGE_EXIT = { x: GARAGE_SITE.x, z: BOULEVARD + ROAD / 4, yaw: Math.PI / 2 } as const;
const INSIDE = { west: GARAGE_DOOR.x - 2.75, east: GARAGE_DOOR.x + 2.75, north: GARAGE_DOOR.z - GARAGE.depth + 0.5, south: GARAGE_DOOR.z, top: 2.6 } as const;

/** Recul possible de la caméra, en mètres ; Infinity hors du garage. La porte reste ouverte. */
export function roomFor(p: Point, y: number, yaw: number, pitch: number): number {
  const { x, z } = turned(p);
  if (x < INSIDE.west || x > INSIDE.east || z < INSIDE.north || z > INSIDE.south || y > INSIDE.top) return Infinity;
  const [dx, dy, dz] = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const reach = (from: number, wall: number, step: number) => (Math.abs(step) < 1e-6 ? Infinity : (wall - from) / step);
  const limits = [reach(x, dx > 0 ? INSIDE.east : INSIDE.west, dx), dz < 0 ? reach(z, INSIDE.north, dz) : Infinity, dy > 0 ? reach(y, INSIDE.top, dy) : Infinity];
  return Math.max(1.5, Math.min(...limits) - 0.2);
}

export const HOME_RECIPES = {
  garage: prop('garage', GARAGE_MODEL, { options: { voxel: 0.125, precise: true } }), driveway: prop('driveway', DRIVEWAY, { options: SWEPT, solid: undefined, shadow: false }), flagstone: prop('flagstone', FLAGSTONE, { options: SWEPT, solid: undefined, shadow: false, reach: 3 }),
  picket: prop('picket', PICKET, { options: { voxel: 0.0625 }, reach: 3 }), gate: prop('home-gate', GATE, { options: { voxel: 0.0625, precise: true } }), hedge: prop('home-hedge', HEDGE), deck: prop('deck', DECK), pool: prop('pool', POOL, { options: SWEPT }), lounger: prop('lounger', LOUNGER), oak: prop('oak', TREEHOUSE, { options: LARGE, hides: [2.6, 8] }),
  hammock: prop('hammock', HAMMOCK), fire: prop('fire', FIRE_PIT), border: prop('border', BORDER), lights: prop('lights', festoon(7.75), { solid: undefined, shadow: false }), vegetables: prop('home-vegetables', YARDS[0]), scarecrow: prop('home-scarecrow', SCARECROW),
  apple: prop('home-apple', APPLE_TREE, { options: TREE, solid: [0.6, 3], hides: [1.3, 3.6] }), boat: prop('home-boat', ROWBOAT), rack: RACK,
};

const { w, d } = HOME_GROUNDS;
const [WEST, EAST, NORTH, SOUTH] = [-w / 2, w / 2, -d / 2, d / 2];

/** La clôture : ouverte devant le garage, la maison et le portillon, et sur le ponton. */
function fence(placer: Placer): void {
  for (const x of [-15.4, -13.4, -4.6, 12.1, 14.1, 15.7]) placer.put(HOME_RECIPES.picket, x, SOUTH);
  placer.put(HOME_RECIPES.gate, 10, SOUTH);
  for (let k = 1; k < d; k += 2) {
    placer.put(HOME_RECIPES.picket, WEST, SOUTH - k, -Math.PI / 2);
    placer.put(HOME_RECIPES.picket, EAST, SOUTH - k, Math.PI / 2);
    if (k > 7) placer.put(HOME_RECIPES.hedge, EAST - 0.7, SOUTH - k, -Math.PI / 2);
  }
  // Côté mer, pas de haie : on voit le large depuis la terrasse.
  for (let x = WEST + 1; x < EAST; x += 2) if (Math.abs(x + 0.5) > 1.6) placer.put(HOME_RECIPES.picket, x, NORTH, Math.PI);
}

/** Derrière la maison : la terrasse et ses lampions, le bassin, le chêne à la cabane. */
function yard(placer: Placer): void {
  placer.put(HOME_RECIPES.deck, 2.8, -0.7);
  placer.put(HOME_RECIPES.lights, 2.8, -3.25, 0, { y: 3.35 });
  placer.put(HOME_RECIPES.pool, -9.2, -2.9);
  for (const x of [-11.4, -9.6]) placer.put(HOME_RECIPES.lounger, x, 1.4, Math.PI + (x + 10.2) * 0.15);
  placer.put(HOME_RECIPES.oak, 11.4, -5.4, -0.5);
  placer.put(HOME_RECIPES.fire, 3.2, -7.5, 0.4);
  placer.put(HOME_RECIPES.hammock, -4.4, -8.2, 0.12);
  placer.put(HOME_RECIPES.vegetables, -12.8, -8.2);
  placer.put(HOME_RECIPES.scarecrow, -9.4, -8.3, 0.3);
  for (const [x, z] of [[13.5, 1.8], [12.8, 6.8]]) placer.put(HOME_RECIPES.apple, x, z, x);
}

/** Du portillon à la terrasse, des dalles dans l'herbe et des fleurs le long du mur. */
function borders(placer: Placer): void {
  for (const [i, [x, z]] of [[10.4, 9.8], [10.6, 8.3], [10.4, 6.8], [10.6, 5.3], [10.3, 3.8], [9.7, 2.3], [8.6, 1]].entries()) placer.put(HOME_RECIPES.flagstone, x, z, hash(i, 4) - 0.5);
  for (const z of [4.7, 8]) placer.put(HOME_RECIPES.border, 8.95, z, Math.PI / 2);
  placer.put(HOME_RECIPES.border, 13.4, SOUTH - 0.75, Math.PI);
  placer.put(HOME_RECIPES.border, -14.2, 6, Math.PI / 2);
  for (const [x, z] of [[-2.9, 2.6], [-1.8, -4], [7.5, -3.9]]) placer.put(HYDRANGEA_RECIPE, x, z, x);
  for (const [x, z] of [[-14.8, 2.6], [-4.5, 3.7], [14.9, -2], [7.4, -9.3]]) placer.put(BUSH_RECIPE, x, z, x);
}

/** Des fleurs dans l'herbe, là où il reste de la place. */
function wildflowers(placer: Placer): void {
  const wide = new Set([HOME_RECIPES.deck, HOME_RECIPES.pool]);
  for (let i = 0; i < 26; i++) {
    const p = { x: WEST + 1.5 + hash(i, 1) * (w - 3), z: NORTH + 1.2 + hash(i, 2) * 9 };
    if (placer.items.every((item) => Math.hypot(item.x - p.x, item.z - p.z) > (wide.has(item.recipe) ? 5.2 : 1.6))) placer.put(FLOWER_RECIPES[i % 3], p.x, p.z, i, { scale: 1.2 });
  }
}

/** Du boulevard au garage. Autour, des palmiers et des rochers dans le sable. */
function approach(placer: Placer): void {
  for (let z = SOUTH + 0.5; z < SOUTH + HOME_LANE.d; z += 2) placer.put(HOME_RECIPES.driveway, GARAGE_DOOR.x, z, 0, { y: 0.03 });
  for (const [x, z, scale] of [[-13.2, 14, 1.3], [-13.6, 21, 1.15], [-4.6, 18.4, 1.25], [14, 14.6, 1.35], [20.2, 4, 1.2], [19.6, -8, 1.3], [-19.8, -3, 1.25], [-20, 7.6, 1.1]]) placer.put(PALM_RECIPE, x, z, x * 3, { scale });
  for (const [x, z] of [[12.4, 13], [-3.2, 13], [-13, 12.6]]) placer.put(HYDRANGEA_RECIPE, x, z, z + x);
  for (const [x, z, scale] of [[-19.4, -11, 1.1], [-18.4, -12.4, 0.7], [20, -1.4, 0.9], [18.8, 11, 1]]) placer.put(ROCK_RECIPE, x, z, x, { scale });
}

const HOME_RACK: Point = { x: -4.2, z: 7.8 };

/** La maison du renard : son garage, son jardin et ses abords. */
export function homeItems(season: Season): Furnishing {
  const placer = new Placer();
  placer.put(HOME_RECIPES.garage, GARAGE_DOOR.x, GARAGE_DOOR.z - GARAGE.depth / 2);
  fence(placer);
  yard(placer);
  borders(placer);
  for (const { recipe, x, z, yaw } of HOME_TOUCHES[season]) placer.put(recipe, x, z, yaw);
  wildflowers(placer);
  approach(placer);
  placer.put(HOME_RECIPES.rack, HOME_RACK.x, HOME_RACK.z);
  placer.put(HOME_RECIPES.boat, -3.4, -24, 0.1, { y: WATER_LEVEL + 0.1 });
  return { items: placer.items.map((item) => ({ ...item, ...turned(item), yaw: (item.yaw ?? 0) + TURN })), bikes: onRack(turned(HOME_RACK), TURN, (salt) => hash(salt, 9)) };
}

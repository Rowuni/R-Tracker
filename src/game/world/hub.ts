import { BIKES } from '../models/cars';
import { APPLE_TREE, SCARECROW } from '../models/gardens';
import { BORDER, DECK, DRIVEWAY, FIRE_PIT, FLAGSTONE, GARAGE, GARAGE_MODEL, GATE, HAMMOCK, HEDGE, LOUNGER, PICKET, POOL, TREEHOUSE } from '../models/home';
import { BENCH, BIKE_RACK, YARDS } from '../models/nature';
import { ARC, ARC_BED, FLOWER_CART, FLOWER_GATE, GRAND_FOUNTAIN, LOW_HEDGE, PARTERRE, SIDE_BED, TERRACE, TOPIARIES, TREE_BENCH, TUB, festoon, inArc } from '../models/plaza';
import type { BufferGeometry } from 'three';
import { toGeometry } from '../core/kit';
import { MeshData, linear } from '../core/mesh-data';
import { hash, mix, type Model } from '../core/model';
import { ESPLANADE, PLAZA, RING, SERVICE_SITES, doorstep, type Point, type Rect } from './layout';
import { BUSH_RECIPE, FLOWER_RECIPES, HYDRANGEA_RECIPE, LARGE, PROP, TREE, TREE_RECIPES } from './recipes';
import type { Item, Recipe } from './sectors';
import { RAISED, WALK } from './surfaces';

/** Le cœur de la ville, là où l'on revient toujours : la place et la maison du renard. */

const prop = (key: string, model: Model, extra: Partial<Recipe> = {}): Recipe => ({ key: `hub:${key}`, model, options: PROP, solid: true, ...extra });
/** Longueur d'une guirlande : d'un lampadaire de la place au suivant. */
const [NEAR_LAMP, CORNER_LAMP] = [6, PLAZA - 0.9];
const SPAN = CORNER_LAMP - NEAR_LAMP;

const PLAZA_RECIPES = {
  fountain: prop('fountain', GRAND_FOUNTAIN), bed: prop('bed', ARC_BED, { options: { ...LARGE, precise: true } }), gate: prop('gate', FLOWER_GATE, { hides: [4.5, 5.5] }), ring: prop('ring', TREE_BENCH), hedge: prop('hedge', LOW_HEDGE),
  festoon: prop('festoon', festoon(SPAN), { solid: undefined, shadow: false }), cart: prop('cart', FLOWER_CART), parterre: prop('parterre', PARTERRE), tub: prop('tub', TUB), bench: prop('bench', BENCH), terrace: prop('terrace', TERRACE), rack: prop('rack', BIKE_RACK),
  sideBed: prop('side-bed', SIDE_BED),
  topiaries: TOPIARIES.map((model, i) => prop(`topiary:${i}`, model)),
};

export interface Ready extends Point {
  yaw: number;
  kind: number;
}
/** Deux vélos de part et d'autre d'arceaux posés là. */
export const onRack = ({ x, z }: Point, yaw: number, draw: (salt: number) => number): Ready[] =>
  [-0.55, 0.55].map((side, i) => {
    const across = side + 0.26 * Math.sign(side);
    return { x: x + across * Math.cos(yaw), z: z - across * Math.sin(yaw), yaw: yaw + (draw(i) < 0.5 ? 0 : Math.PI), kind: BIKES[Math.floor(draw(i + 7) * BIKES.length)] };
  });

const PLAZA_RACK = { x: -15.6, z: 8.6, yaw: Math.PI / 2 } as const;

export const MARKET: Point = { x: 8.6, z: ESPLANADE.z };
/** Devant l'étal, côté allée. */
export const MARKET_STOP: Point = { x: MARKET.x - 4, z: MARKET.z };

export function plazaItems(): { items: Item[]; bikes: Ready[] } {
  const items: Item[] = [];
  const floor = RAISED[WALK];
  const put = (recipe: Recipe, x: number, z: number, yaw = 0, { y = floor, scale = 1 } = {}) => items.push({ recipe, x, z, yaw, y, scale });
  put(PLAZA_RECIPES.fountain, 0, 0);
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    // Un massif et un buis taillé sur chaque diagonale, un banc devant, une arche fleurie sur chaque axe.
    const diagonal = turn + Math.PI / 4;
    const [sin, cos] = [Math.sin(diagonal), Math.cos(diagonal)];
    /** Point du massif : de travers, puis vers l'extérieur. */
    const planted = (across: number, out: number): Point => ({ x: sin * (ARC.middle + out) + across * cos, z: cos * (ARC.middle + out) - across * sin });
    const middle = planted(0, 0);
    put(PLAZA_RECIPES.bed, middle.x, middle.z, diagonal);
    put(PLAZA_RECIPES.topiaries[i], middle.x, middle.z, diagonal, { y: floor + 0.5 });
    for (let a = -5; a <= 5; a += 0.62) {
      for (let b = -2.5; b <= 2.5; b += 0.62) {
        if (!inArc(a, b, 1) || Math.hypot(a, b) < 1.5) continue;
        const p = planted(a, b);
        // Des rangs d'une même couleur, comme un tapis.
        put(FLOWER_RECIPES[Math.floor(Math.hypot(a, b + ARC.middle) / 0.9 + i) % 3], p.x, p.z, a, { y: floor + 0.46, scale: 1.7 });
      }
    }
    put(PLAZA_RECIPES.bench, sin * 8.5, cos * 8.5, diagonal + Math.PI);
    put(PLAZA_RECIPES.gate, Math.sin(turn) * 17.4, Math.cos(turn) * 17.4, turn);
    const [cx, cz] = [Math.sign(sin) * 15.4, Math.sign(cos) * 15.4];
    put(PLAZA_RECIPES.ring, cx, cz, turn);
    put(TREE_RECIPES[2], cx, cz, i * 1.7, { y: floor + 0.45, scale: 0.95 });
    for (const side of [-1, 1]) {
      // Le long de ce bord : une guirlande d'un lampadaire à l'autre, et une haie basse dessous.
      const along = side * (NEAR_LAMP + SPAN / 2);
      const at = (out: number): Point => ({ x: Math.sin(turn) * out + along * Math.cos(turn), z: Math.cos(turn) * out - along * Math.sin(turn) });
      const [high, low] = [at(CORNER_LAMP), at(18.3)];
      put(PLAZA_RECIPES.festoon, high.x, high.z, turn, { y: floor + 3.55 });
      // Les tables du café prennent la place d'une haie.
      if (!(low.x < -17 && low.z < 0)) put(PLAZA_RECIPES.hedge, low.x, low.z, turn);
    }
  }
  for (const z of [-7.6, -11.3]) put(PLAZA_RECIPES.terrace, -16.5, z, z);
  // La fleuriste, sur l'allée de la mer, en face du marché.
  put(PLAZA_RECIPES.cart, -MARKET.x, MARKET.z, Math.PI / 2);
  put(PLAZA_RECIPES.rack, PLAZA_RACK.x, PLAZA_RACK.z, PLAZA_RACK.yaw);
  // Autour : des parterres, et des lauriers de chaque côté des portes.
  for (const s of [-1, 1]) {
    put(PLAZA_RECIPES.sideBed, s * 9.5, -36.5, 0, { y: 0 });
    put(PLAZA_RECIPES.parterre, 37.4, s * 12.8, 0, { y: 0 });
  }
  for (const { id, x, z, yaw } of SERVICE_SITES) {
    if (id === 'home' || id === 'workshop') continue;
    for (const s of [-1, 1]) {
      const door = doorstep(x, z, yaw, 0.95);
      const aside = s * (id === 'hall' ? 4.4 : 2.7);
      put(PLAZA_RECIPES.tub, door.x + aside * Math.cos(yaw), door.z - aside * Math.sin(yaw), yaw);
    }
  }
  return { items, bikes: onRack(PLAZA_RACK, PLAZA_RACK.yaw, (salt) => hash(salt, 3)) };
}

/** Terrain de la maison, clôturé : de la rue jusqu'aux jardins des voisins. */
export const HOME_GROUNDS: Rect = { x: -59.8, z: 5.6, w: 33, d: 22 };
export const GARAGE_SITE = { x: -69, z: 16, yaw: 0 } as const;
/** Là où dort la voiture, là où l'on s'arrête pour la ranger, et là où elle ressort. */
export const GARAGE_BAY: Point = { x: GARAGE_SITE.x, z: GARAGE_SITE.z - GARAGE.depth / 2 + 0.4 };
export const GARAGE_STOP: Point = { x: GARAGE_SITE.x, z: GARAGE_SITE.z + 2.2 };

/** En sortant du garage : sur la file de droite, vers la place. */
export const GARAGE_EXIT = { x: GARAGE_SITE.x, z: RING + 1.75, yaw: Math.PI / 2 } as const;
const INSIDE = { west: GARAGE_SITE.x - 2.75, east: GARAGE_SITE.x + 2.75, north: GARAGE_SITE.z - GARAGE.depth + 0.5, south: GARAGE_SITE.z, top: 2.6 } as const;

/** Recul possible de la caméra, en mètres ; Infinity hors du garage. La porte reste ouverte. */
export function roomFor({ x, z }: Point, y: number, yaw: number, pitch: number): number {
  if (x < INSIDE.west || x > INSIDE.east || z < INSIDE.north || z > INSIDE.south || y > INSIDE.top) return Infinity;
  const [dx, dy, dz] = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const reach = (from: number, wall: number, step: number) => (Math.abs(step) < 1e-6 ? Infinity : (wall - from) / step);
  const limits = [reach(x, dx > 0 ? INSIDE.east : INSIDE.west, dx), dz < 0 ? reach(z, INSIDE.north, dz) : Infinity, dy > 0 ? reach(y, INSIDE.top, dy) : Infinity];
  return Math.max(1.5, Math.min(...limits) - 0.2);
}

const HOME_RECIPES = {
  garage: prop('garage', GARAGE_MODEL, { options: { voxel: 0.125, precise: true } }), driveway: prop('driveway', DRIVEWAY, { solid: undefined, shadow: false }), flagstone: prop('flagstone', FLAGSTONE, { solid: undefined, shadow: false, reach: 3 }),
  picket: prop('picket', PICKET, { options: { voxel: 0.0625 }, reach: 3 }), gate: prop('home-gate', GATE, { options: { voxel: 0.0625, precise: true } }), hedge: prop('home-hedge', HEDGE), deck: prop('deck', DECK), pool: prop('pool', POOL), lounger: prop('lounger', LOUNGER), oak: prop('oak', TREEHOUSE, { options: LARGE, hides: [2.6, 8] }),
  hammock: prop('hammock', HAMMOCK), fire: prop('fire', FIRE_PIT), border: prop('border', BORDER), lights: prop('lights', festoon(7.75), { solid: undefined, shadow: false }), vegetables: prop('home-vegetables', YARDS[0]), scarecrow: prop('home-scarecrow', SCARECROW),
  apple: prop('home-apple', APPLE_TREE, { options: TREE, solid: [0.6, 3], hides: [1.3, 3.6] }), rack: PLAZA_RECIPES.rack,
};

export const HUB_RECIPES: readonly Recipe[] = [...Object.values(PLAZA_RECIPES), ...Object.values(HOME_RECIPES)].flat();

export function homeItems(): { items: Item[]; bikes: Ready[] } {
  const items: Item[] = [];
  const put = (recipe: Recipe, x: number, z: number, yaw = 0, { y = 0, scale = 1 } = {}) => items.push({ recipe, x, z, yaw, y, scale });
  put(HOME_RECIPES.garage, GARAGE_SITE.x, GARAGE_SITE.z - GARAGE.depth / 2);
  put(HOME_RECIPES.driveway, GARAGE_SITE.x, 17, 0, { y: 0.03 });
  const { x, z, w, d } = HOME_GROUNDS;
  const [west, east, north, south] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  // La clôture : pleine sur trois côtés, ouverte devant le garage, la maison et le portillon.
  for (const fx of [-75.2, -73.2, -64.4, -47.7, -45.7, -44.1]) put(HOME_RECIPES.picket, fx, south);
  put(HOME_RECIPES.gate, -49.8, south);
  for (let k = 1; k < d; k += 2) {
    put(HOME_RECIPES.picket, west, south - k, -Math.PI / 2);
    put(HOME_RECIPES.picket, east, south - k, Math.PI / 2);
    if (k > 7) put(HOME_RECIPES.hedge, east - 0.7, south - k, -Math.PI / 2);
  }
  for (let k = 1; k < w; k += 2) {
    put(HOME_RECIPES.picket, west + k, north, Math.PI);
    if (k < w - 6) put(HOME_RECIPES.hedge, west + k, north + 0.7);
  }
  // Derrière la maison : la terrasse et ses lampions, le bassin, le chêne à la cabane.
  put(HOME_RECIPES.deck, -57, 4.9);
  put(HOME_RECIPES.lights, -57, 2.35, 0, { y: 3.35 });
  put(HOME_RECIPES.pool, -69, 2.7);
  for (const lx of [-71.2, -69.4]) put(HOME_RECIPES.lounger, lx, 7, Math.PI + (lx + 70) * 0.15);
  put(HOME_RECIPES.oak, -48.4, 0.2, -0.5);
  put(HOME_RECIPES.fire, -56.6, -1.9, 0.4);
  put(HOME_RECIPES.hammock, -63, -2.6, 0.12);
  put(HOME_RECIPES.vegetables, -72.6, -2.6);
  put(HOME_RECIPES.scarecrow, -69.2, -2.7, 0.3);
  for (const [ax, az] of [[-46.3, 7.4], [-47, 12.4]]) put(HOME_RECIPES.apple, ax, az, ax);
  // Du portillon à la terrasse, des dalles dans l'herbe et des fleurs le long du mur.
  for (const [i, [px, pz]] of [[-49.8, 15.4], [-49.6, 13.9], [-49.8, 12.4], [-49.6, 10.9], [-49.9, 9.4], [-50.4, 7.9], [-51.5, 6.6]].entries()) put(HOME_RECIPES.flagstone, px, pz, hash(i, 4) - 0.5);
  for (const bz of [10.3, 13.6]) put(HOME_RECIPES.border, -51.3, bz, Math.PI / 2);
  put(HOME_RECIPES.border, -46.4, south - 0.75, Math.PI);
  put(HOME_RECIPES.border, -74, 11.6, Math.PI / 2);
  for (const [hx, hz] of [[-60.9, 17.1], [-53.1, 17.1], [-62.7, 8.2], [-61.6, 1.6], [-52.3, 1.7]]) put(HYDRANGEA_RECIPE, hx, hz, hx);
  for (const [bx, bz] of [[-74.6, 8.2], [-64.3, 9.3], [-44.9, 3.6], [-52.4, -3.7]]) put(BUSH_RECIPE, bx, bz, bx);
  for (let i = 0; i < 26; i++) {
    const p = { x: west + 1.5 + hash(i, 1) * (w - 3), z: north + 2 + hash(i, 2) * 8 };
    if (items.every((item) => Math.hypot(item.x - p.x, item.z - p.z) > (item.recipe === HOME_RECIPES.deck || item.recipe === HOME_RECIPES.pool ? 5.2 : 1.6))) put(FLOWER_RECIPES[i % 3], p.x, p.z, i, { scale: 1.2 });
  }
  const rack = { x: -64, z: 13.4 };
  put(HOME_RECIPES.rack, rack.x, rack.z);
  return { items, bikes: onRack(rack, 0, (salt) => hash(salt, 9)) };
}

const [CREAM, SAND, CLAY, BRICK, TEAL, DEEP, LIGHT] = [0xeadbbb, 0xdcc296, 0xcf8a5f, 0xb5613f, 0x4fa596, 0x2f7f78, 0xf7efdc];
/** Rayons de la rose des vents : ses quatre grandes pointes, les petites, et le creux entre deux. */
const [LONG, SHORT, NOTCH] = [9, 7.4, 5];

/** Couleur d'un pavé de la place : une rose des vents autour de la fontaine, un anneau, et une frise au bord. */
export function pavingAt(x: number, z: number): number {
  const [radius, angle] = [Math.hypot(x, z), Math.atan2(x, z)];
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const along = Math.min(Math.abs(x), Math.abs(z));
  // Au bord, des triangles qui se répondent entre deux liserés.
  if (edge > 19.5) return BRICK;
  if (edge > 18.25) return ((((x + z) * 0.8) % 2) + 2) % 2 < 1 ? CLAY : LIGHT;
  if (edge > 18) return BRICK;
  if (radius < LONG + 0.25) {
    const point = Math.round(angle / (Math.PI / 4));
    const off = angle - point * (Math.PI / 4);
    const [tip, half] = [point % 2 === 0 ? LONG : SHORT, Math.PI / 8];
    const reach = (tip * NOTCH * Math.sin(half)) / (tip * Math.sin(Math.abs(off)) + NOTCH * Math.sin(half - Math.abs(off)));
    if (radius < reach) return point % 2 === 0 ? (off > 0 ? CLAY : BRICK) : off > 0 ? TEAL : DEEP;
    return radius > LONG - 0.25 ? BRICK : LIGHT;
  }
  // Une allée claire part de chaque pointe vers les arches.
  if (along < 2) return along > 1.75 ? CLAY : Math.floor(edge / 1.5) % 2 ? LIGHT : CREAM;
  if (radius > 14 && radius < 14.75) return Math.floor((angle / (Math.PI * 2)) * 72 + 72) % 2 ? DEEP : LIGHT;
  if (radius > 13.75 && radius < 15) return BRICK;
  // Ailleurs, des pavés en éventail, d'un ton à l'autre.
  return mix(CREAM, SAND, Math.floor(radius * 1.35 + Math.abs(Math.sin(angle * 12)) * 1.1) % 2 ? 0.25 : 0.8);
}

/** Un doigt au-dessus de la dalle. */
const MOSAIC = 0.115;
/** Côté d'un pavé, en mètres. */
export const PAVER = 0.25;

/** La mosaïque de la place, d'un seul dessin : les pavés voisins d'une même couleur sont réunis. */
export function mosaicGeometry(): BufferGeometry {
  const data = new MeshData();
  const count = (PLAZA * 2) / PAVER;
  const at = (i: number) => -PLAZA + i * PAVER;
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < count;) {
      const color = pavingAt(at(i + 0.5), at(j + 0.5));
      let end = i + 1;
      while (end < count && pavingAt(at(end + 0.5), at(j + 0.5)) === color) end++;
      const [r, g, b] = linear(color);
      const [p, q, s, t] = [[i, j], [i, j + 1], [end, j + 1], [end, j]].map(([u, v]) => data.vertex(at(u), MOSAIC, at(v), 0, 1, 0, r, g, b));
      data.triangle(p, q, s);
      data.triangle(p, s, t);
      i = end;
    }
  }
  return toGeometry(data);
}

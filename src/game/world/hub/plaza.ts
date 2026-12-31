import { hash } from '../../core/model';
import { BENCH } from '../../models/nature';
import { ARC, ARC_BED, FLOWER_CART, FLOWER_GATE, GRAND_FOUNTAIN, LOW_HEDGE, PARTERRE, SIDE_BED, TERRACE, TOPIARIES, TREE_BENCH, TUB, festoon, inArc } from '../../models/plaza';
import { ESPLANADE, PLAZA, SERVICE_SITES, doorstep, type Point } from '../layout';
import { FLOWER_RECIPES, LARGE, TREE_RECIPES } from '../recipes';
import { RAISED, WALK } from '../surfaces';
import { Placer, RACK, onRack, prop, type Furnishing } from './rack';

/** Longueur d'une guirlande : d'un lampadaire de la place au suivant. */
const [NEAR_LAMP, CORNER_LAMP] = [6, PLAZA - 0.9];
const SPAN = CORNER_LAMP - NEAR_LAMP;

export const PLAZA_RECIPES = {
  fountain: prop('fountain', GRAND_FOUNTAIN), bed: prop('bed', ARC_BED, { options: { ...LARGE, precise: true } }), gate: prop('gate', FLOWER_GATE, { hides: [4.5, 5.5] }), ring: prop('ring', TREE_BENCH), hedge: prop('hedge', LOW_HEDGE),
  festoon: prop('festoon', festoon(SPAN), { solid: undefined, shadow: false }), cart: prop('cart', FLOWER_CART), parterre: prop('parterre', PARTERRE), tub: prop('tub', TUB), bench: prop('bench', BENCH), terrace: prop('terrace', TERRACE), rack: RACK,
  sideBed: prop('side-bed', SIDE_BED),
  topiaries: TOPIARIES.map((model, i) => prop(`topiary:${i}`, model)),
};

const PLAZA_RACK = { x: -15.6, z: 8.6, yaw: Math.PI / 2 } as const;

export const MARKET: Point = { x: 8.6, z: ESPLANADE.z };
/** Devant l'étal, côté allée. */
export const MARKET_STOP: Point = { x: MARKET.x - 4, z: MARKET.z };

const FLOOR = RAISED[WALK];
const QUARTER = Math.PI / 2;

/** Un massif et son buis taillé, sur une diagonale, et un banc devant. */
function flowerBed(placer: Placer, i: number): void {
  const diagonal = i * QUARTER + Math.PI / 4;
  const [sin, cos] = [Math.sin(diagonal), Math.cos(diagonal)];
  /** Point du massif : de travers, puis vers l'extérieur. */
  const planted = (across: number, out: number): Point => ({ x: sin * (ARC.middle + out) + across * cos, z: cos * (ARC.middle + out) - across * sin });
  const middle = planted(0, 0);
  placer.put(PLAZA_RECIPES.bed, middle.x, middle.z, diagonal);
  placer.put(PLAZA_RECIPES.topiaries[i], middle.x, middle.z, diagonal, { y: FLOOR + 0.5 });
  for (let a = -5; a <= 5; a += 0.62) {
    for (let b = -2.5; b <= 2.5; b += 0.62) {
      if (!inArc(a, b, 1) || Math.hypot(a, b) < 1.5) continue;
      const p = planted(a, b);
      // Des rangs d'une même couleur, comme un tapis.
      placer.put(FLOWER_RECIPES[Math.floor(Math.hypot(a, b + ARC.middle) / 0.9 + i) % 3], p.x, p.z, a, { y: FLOOR + 0.46, scale: 1.7 });
    }
  }
  placer.put(PLAZA_RECIPES.bench, sin * 8.5, cos * 8.5, diagonal + Math.PI);
}

/** Un bord de la place : son arche, l'arbre du coin, une guirlande et une haie de chaque côté. */
function edge(placer: Placer, i: number): void {
  const turn = i * QUARTER;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  placer.put(PLAZA_RECIPES.gate, sin * 17.4, cos * 17.4, turn);
  const [cx, cz] = [Math.sign(Math.sin(turn + Math.PI / 4)) * 15.4, Math.sign(Math.cos(turn + Math.PI / 4)) * 15.4];
  placer.put(PLAZA_RECIPES.ring, cx, cz, turn);
  placer.put(TREE_RECIPES[2], cx, cz, i * 1.7, { y: FLOOR + 0.45, scale: 0.95 });
  for (const side of [-1, 1]) {
    const along = side * (NEAR_LAMP + SPAN / 2);
    const at = (out: number): Point => ({ x: sin * out + along * cos, z: cos * out - along * sin });
    const [high, low] = [at(CORNER_LAMP), at(18.3)];
    placer.put(PLAZA_RECIPES.festoon, high.x, high.z, turn, { y: FLOOR + 3.55 });
    // Les tables du café prennent la place d'une haie.
    if (!(low.x < -17 && low.z < 0)) placer.put(PLAZA_RECIPES.hedge, low.x, low.z, turn);
  }
}

/** Autour : des parterres, et des lauriers de chaque côté des portes. */
function surroundings(placer: Placer): void {
  for (const s of [-1, 1]) {
    placer.put(PLAZA_RECIPES.sideBed, s * 9.5, -36.5, 0, { y: 0 });
    placer.put(PLAZA_RECIPES.parterre, 37.4, s * 12.8, 0, { y: 0 });
  }
  for (const { id, x, z, yaw } of SERVICE_SITES) {
    if (id === 'home' || id === 'workshop') continue;
    for (const s of [-1, 1]) {
      const door = doorstep(x, z, yaw, 0.95);
      const aside = s * (id === 'hall' ? 4.4 : 2.7);
      placer.put(PLAZA_RECIPES.tub, door.x + aside * Math.cos(yaw), door.z - aside * Math.sin(yaw), yaw);
    }
  }
}

/** La place, là où l'on revient toujours. */
export function plazaItems(): Furnishing {
  const placer = new Placer(FLOOR);
  placer.put(PLAZA_RECIPES.fountain, 0, 0);
  for (let i = 0; i < 4; i++) {
    flowerBed(placer, i);
    edge(placer, i);
  }
  for (const z of [-7.6, -11.3]) placer.put(PLAZA_RECIPES.terrace, -16.5, z, z);
  // La fleuriste, sur l'allée de la mer, en face du marché.
  placer.put(PLAZA_RECIPES.cart, -MARKET.x, MARKET.z, Math.PI / 2);
  placer.put(PLAZA_RECIPES.rack, PLAZA_RACK.x, PLAZA_RACK.z, PLAZA_RACK.yaw);
  surroundings(placer);
  return { items: placer.items, bikes: onRack(PLAZA_RACK, PLAZA_RACK.yaw, (salt) => hash(salt, 3)) };
}

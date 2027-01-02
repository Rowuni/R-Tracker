import type { ServiceId } from '../models/services';
import { labBeside, type Lab } from './lab';
import { BOULEVARD, FRONT, PLAZA, RING, ROAD, SIDEWALK, SLOT, doorstep, type Point, type Rect } from './measures';
import type { Lot, Plan } from './plan';
import { Quarter, farGrid, nearGrid } from './quarter';

export * from './measures';
export type { Block, District, Lot, Plan, Street } from './plan';

/** Le centre ancien entoure la place, à l'origine. Au sud, la mer : plage à l'ouest, jetée au milieu, port à l'est. À l'ouest, un pont mène à l'île des entreprises dont tout est fini. */

/** Les terrains de l'île d'en face se comptent à partir d'ici. */
export const FAR_LOTS = 1_000_000;
/** Campagne autour de la ville, puis bras de mer, puis campagne de l'île d'en face. */
export const MARGIN = 42;
const STRAIT = 44;
const FAR_COAST = 26;
/** Une tête de pont commence assez loin de l'eau pour partir du sol plat. */
const BRIDGE_HEAD = 21;
export const SOUTH_EDGE = 84;
/** Au sud de cette ligne, on marche dans le sable ou sur les quais. */
export const SHORE_LINE = BOULEVARD + ROAD / 2 + SIDEWALK;
export const WATER_LEVEL = -0.9;

/** Pâtés de maisons de chaque côté du pont. */
export type Size = readonly [number, number];

export interface Layout {
  /** Change quand la ville ou l'île d'en face s'agrandit. */
  id: string;
  /** Tous les terrains, des deux côtés du pont. */
  lots: readonly Lot[];
  near: Plan;
  far: Plan;
  /** Emprise de la ville, sans l'île d'en face. */
  town: Plan['town'];
  bridge: Rect;
  /** Routes entre chaque ville et sa tête de pont. */
  causeways: readonly Rect[];
  /** Tentes et feu de camp, au bord de l'eau, loin des immeubles. */
  camp: Rect;
  lab: Lab | null;
}

export interface ServiceSite extends Point {
  id: ServiceId;
  yaw: number;
}

/** Le terrain du renard, sur sa presqu'île à l'ouest de la plage : l'entrée vers la ville, la terrasse vers le large. */
export const HOME_GROUNDS: Rect = { x: -90, z: 95, w: 33, d: 22 };
/** Allée du boulevard au garage. */
export const HOME_LANE: Rect = { x: HOME_GROUNDS.x + 9.2, z: (SHORE_LINE + HOME_GROUNDS.z - HOME_GROUNDS.d / 2) / 2, w: 5.25, d: HOME_GROUNDS.z - HOME_GROUNDS.d / 2 - SHORE_LINE };
const HOME_PIER: Rect = { x: HOME_GROUNDS.x + 0.5, z: 115.5, w: 3, d: 17 };

const EDGE = PLAZA + ROAD + SIDEWALK + 1;
/** La mairie dans l'axe de la place, les services autour. */
export const SERVICE_SITES: readonly ServiceSite[] = [
  { id: 'hall', x: 0, z: -EDGE, yaw: 0 },
  { id: 'center', x: EDGE, z: 0, yaw: -Math.PI / 2 },
  { id: 'cafe', x: -EDGE, z: -8.5, yaw: Math.PI / 2 },
  { id: 'post', x: -EDGE, z: 7, yaw: Math.PI / 2 },
  { id: 'home', x: HOME_GROUNDS.x - 2.8, z: HOME_GROUNDS.z - 10.4, yaw: Math.PI },
  { id: 'workshop', x: RING + SLOT * 2, z: BOULEVARD - FRONT, yaw: 0 },
];

export const PARK: Rect = { x: -57, z: 42.75, w: 52, d: 24 };
export const POND = { x: -60, z: 43.5, r: 8 } as const;
/** Allée plantée qui descend de la place à la mer. */
export const ESPLANADE: Rect = { x: 0, z: (PLAZA + ROAD + BOULEVARD - ROAD / 2) / 2, w: 34, d: BOULEVARD - ROAD / 2 - PLAZA - ROAD };

/** Petit square en face de l'étang. */
export const SQUARE: Rect = { x: -57, z: 11.5, w: 14, d: 11 };

/** Ce qui occupe déjà le centre. L'ordre des terrains en dépend : le changer déplacerait les entreprises des parties en cours. */
const RESERVED: readonly Rect[] = [
  ...SERVICE_SITES.filter(({ id }) => id !== 'home').map(({ x, z, yaw }): Rect => {
    const middle = doorstep(x, z, yaw, -4.5);
    return Math.abs(Math.sin(yaw)) > 0.5 ? { ...middle, w: 11, d: 17 } : { ...middle, w: 14, d: 11 };
  }),
  SQUARE, PARK, ESPLANADE, { x: 0, z: 0, w: EDGE * 2, d: EDGE * 2 },
];

export const QUARTERS = [new Quarter(nearGrid(RESERVED), 0), new Quarter(farGrid, FAR_LOTS)] as const;
export const FIRST: Size = [3, 1];

/** Taille de la ville à chaque étape, en pâtés de maisons : un quart de plus à chaque fois. */
export function grown(side: 0 | 1, needed: number): number {
  let count = FIRST[side];
  while (count < needed) count = Math.ceil(count * 1.25);
  return count;
}

let drawn: Layout | null = null;

export function createLayout([count, farCount]: Size = FIRST, withLab = false): Layout {
  const id = `${count}:${farCount}${withLab ? ':lab' : ''}`;
  if (drawn?.id === id) return drawn;
  const near = QUARTERS[0].plan(count);
  const east = near.town.west - MARGIN - STRAIT - FAR_COAST;
  const far = QUARTERS[1].plan(farCount, east - 8);
  // Sur la grille des pavés : la rue s'arrête là où le tablier commence, sans jour ni chevauchement.
  const [start, end] = [near.town.west - MARGIN + BRIDGE_HEAD, east + FAR_COAST - BRIDGE_HEAD].map((x) => Math.round(x * 2) / 2);
  const road = (a: number, b: number): Rect => ({ x: (a + b) / 2, z: BOULEVARD, w: b - a, d: ROAD });
  const camp = Math.min(...far.nodes.filter((n) => Math.abs(n.z - BOULEVARD) < 1).map((n) => n.x)) + 26;
  const lab = withLab ? labBeside(near.town.east) : null;
  drawn = {
    id, near, far, lab, town: near.town, lots: [...near.lots, ...far.lots, ...(lab?.lots ?? [])],
    bridge: { x: (start + end) / 2, z: BOULEVARD, w: start - end, d: 11 },
    causeways: [road(start, near.gate.x + 1), road(far.gate.x - 1, end)],
    camp: { x: camp, z: BOULEVARD + 35, w: 26, d: 16 },
  };
  return drawn;
}

/** Quais et jetée : des dalles posées sur le fond, au-dessus de l'eau. */
const PROMENADE: Rect = { x: 5, z: (SHORE_LINE + 79) / 2, w: 58, d: 79 - SHORE_LINE };
export const PORT: Rect = { x: 67, z: (SHORE_LINE + 88) / 2, w: 66, d: 88 - SHORE_LINE };
const PIER: Rect = { x: 0, z: 95, w: 5, d: 32 };
export const PIER_HEAD: Rect = { x: 0, z: 118, w: 18, d: 14 };
export const MARINA: readonly Rect[] = [{ x: 18, z: 90, w: 2, d: 22 }, { x: 18, z: 100, w: 14, d: 2 }];
const MOLE: Rect = { x: 96.5, z: 101, w: 7, d: 26 };
export const LIGHTHOUSE_AT = { x: 96.5, z: 109 } as const;
export const QUAYS: readonly Rect[] = [PROMENADE, PORT, MOLE];
export const DECKS: readonly Rect[] = [PIER, PIER_HEAD, ...MARINA, HOME_PIER];
export const DECK_TOP = 0.1;
export const PORT_STOP = { x: 39.5, z: 81.5 } as const;

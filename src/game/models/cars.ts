import { textModel } from '../core/bitmap';
import { ball, box, cyl, pair, place, round, type Model, type Prim } from '../core/model';

/** Une voiture que l'on peut conduire. Elle regarde vers +z. */
export interface Car {
  body: Model;
  wheel: Model;
  voxel: number;
  /** Roues : écart au milieu, puis positions avant et arrière, et rayon. */
  axle: { x: number; front: number; rear: number; radius: number };
  width: number;
  length: number;
  /** Vitesse de pointe et accélération, en m/s et m/s². */
  top: number;
  push: number;
  /** Hauteur du renard au volant : sa tête dépasse du toit. */
  seat: { y: number; z: number };
  muscle: boolean;
  /** Un vélo : deux roues, pas de moteur, et l'on se penche dans les virages. */
  bike?: true;
}

const TIRE = 0x23202a;

const cityWheel: Model = [cyl(0, -0.31, 0, 0.62, 0.62, 0.25, TIRE, { turn: [0, 0, Math.PI / 2] }), box(0, -0.125, 0, 0.25, 0.25, 0.25, 0xd5dbe3)].map((p) => (p.kind === 'cyl' ? { ...p, size: [0.62, 0.25, 0.62] as const, at: [0, 0, 0] as const } : p));

const cityCar = (color: number): Car => ({
  voxel: 0.125, width: 1.75, length: 3.6, top: 17, push: 9, seat: { y: 0.72, z: -0.55 }, muscle: false,
  axle: { x: 0.78, front: 1.1, rear: -1.1, radius: 0.31 },
  wheel: cityWheel,
  body: [
    round(0, 0.3, 0, 1.75, 0.75, 3.6, color), box(0, 0.95, -0.15, 1.5, 0.6, 1.9, 0x9fdcf0), box(0, 1.5, -0.15, 1.5, 0.12, 1.75, color), ...pair(box(0.72, 0.95, -0.15, 0.12, 0.6, 0.15, color)),
    ...pair(box(0.55, 0.65, 1.78, 0.3, 0.2, 0.1, 0xffe9a8, { glow: 'light' }), box(0.55, 0.65, -1.78, 0.3, 0.2, 0.1, 0xd8433f)),
  ],
});

const BLUE = 0x1557c8;
const DEEP = 0x1048ab;
const COAL = 0x16181d;
const GLASS = 0x22303f;

/** Une étape de l'habitacle : plus haut, plus court et plus étroit. */
const tier = (y: number, from: number, to: number, width: number): Prim[] => [
  box(0, y, (from + to) / 2, width, 0.125, to - from, GLASS),
  // Montants de la couleur de la carrosserie
  ...pair(box(width / 2 - 0.03, y, from + 0.16, 0.07, 0.125, 0.32, BLUE), box(width / 2 - 0.03, y, to - 0.05, 0.07, 0.125, 0.12, BLUE)),
];

const muscleWheel: Model = [
  { ...cyl(0, 0, 0, 1, 1, 1, TIRE, { turn: [0, 0, Math.PI / 2] }), at: [0, 0, 0], size: [0.75, 0.3, 0.75] },
  // Jantes noires à cinq branches, et l'étrier rouge derrière
  { ...cyl(0, 0, 0, 1, 1, 1, 0x3a3f4a, { turn: [0, 0, Math.PI / 2] }), at: [0, 0, 0], size: [0.56, 0.32, 0.56] },
  ...[0, 1, 2, 3, 4].map((i): Prim => ({ ...box(0, 0, 0, 0.34, 0.5, 0.07, 0x0f1115, { turn: [(i / 5) * Math.PI, 0, 0] }), at: [0, 0, 0] })),
  { ...box(0, 0, 0, 0.35, 0.13, 0.13, 0xd8262c), at: [0, 0.16, 0.1] },
];

/** Coupé américain de 2017 : long capot noir au milieu, regard plissé, calandre immense et aileron. */
const camaro: Car = {
  voxel: 0.0625, width: 2, length: 4.75, top: 140 / 3.6, push: 20, seat: { y: 0.42, z: -0.85 }, muscle: true,
  axle: { x: 0.88, front: 1.5, rear: -1.45, radius: 0.375 },
  wheel: muscleWheel,
  body: [
    // Bas de caisse noir, puis la coque, pincée entre deux ailes musclées
    box(0, 0.15, 0, 1.75, 0.13, 4.5, COAL), box(0, 0.25, 0, 1.8, 0.5, 4.5, BLUE), box(0, 0.31, 2.3, 1.62, 0.38, 0.13, BLUE), box(0, 0.31, -2.3, 1.62, 0.44, 0.13, BLUE),
    ...pair(box(0.93, 0.38, 1.5, 0.13, 0.38, 1.18, BLUE), box(0.93, 0.38, -1.42, 0.13, 0.44, 1.31, BLUE), box(0.86, 0.75, -1.45, 0.25, 0.13, 1.2, BLUE), box(0.84, 0.69, 1.5, 0.25, 0.13, 1.25, BLUE), box(0.91, 0.5, 0.05, 0.03, 0.06, 1.7, DEEP)),
    // Passages de roue
    ...pair(...[1.5, -1.45].map((z) => box(0.95, 0.12, z, 0.25, 0.6, 0.88, COAL))),
    // Capot : une bosse et son extracteur en carbone
    box(0, 0.75, 1.36, 1.56, 0.07, 1.7, BLUE), box(0, 0.81, 1.3, 0.88, 0.06, 1.56, BLUE), box(0, 0.86, 1.25, 0.62, 0.06, 1.06, COAL), ...[0.94, 1.19, 1.44].map((z) => box(0, 0.88, z, 0.5, 0.06, 0.07, 0x3b404b)),
    ...tier(0.75, -1.5, 0.69, 1.56), ...tier(0.875, -1.31, 0.5, 1.5), ...tier(1, -1.13, 0.31, 1.38), ...tier(1.125, -0.94, 0.06, 1.25), box(0, 1.23, -0.45, 1.19, 0.07, 0.94, BLUE),
    // Malle et aileron
    box(0, 0.75, -1.88, 1.62, 0.13, 0.75, BLUE), ...pair(box(0.62, 0.86, -2.12, 0.07, 0.13, 0.13, COAL)), box(0, 0.97, -2.12, 1.75, 0.06, 0.32, COAL),
    // Face : grande bouche noire, fente au-dessus, nœud papillon doré, phares plissés
    box(0, 0.24, 2.36, 1.38, 0.32, 0.07, COAL), box(0, 0.62, 2.36, 1.44, 0.07, 0.07, COAL), box(0, 0.12, 2.38, 1.69, 0.06, 0.25, COAL),
    box(0, 0.62, 2.41, 0.25, 0.06, 0.06, 0xf2c14e), box(0, 0.62, 2.41, 0.13, 0.07, 0.07, 0xffdf8a),
    ...pair(box(0.7, 0.57, 2.37, 0.32, 0.13, 0.07, 0xf4fbff, { glow: 'light' }), box(0.7, 0.68, 2.36, 0.38, 0.05, 0.07, COAL), box(0.76, 0.32, 2.37, 0.07, 0.19, 0.07, 0xf4fbff, { glow: 'light' })),
    // Dos : quatre feux rectangulaires, diffuseur et quatre sorties
    box(0, 0.5, -2.36, 1.56, 0.25, 0.07, COAL), ...pair(box(0.4, 0.55, -2.39, 0.25, 0.15, 0.07, 0xff2a2a, { glow: 'light' }), box(0.69, 0.55, -2.39, 0.25, 0.15, 0.07, 0xff2a2a, { glow: 'light' })),
    box(0, 0.19, -2.36, 1.44, 0.19, 0.07, COAL), ...pair(...[0.5, 0.66].map((x) => box(x, 0.2, -2.4, 0.13, 0.13, 0.13, 0xdfe5ea))), box(0, 0.32, -2.38, 0.44, 0.13, 0.06, 0xf4f1e6),
    ...pair(box(0.94, 0.83, 0.45, 0.19, 0.13, 0.13, BLUE)),
  ],
};

type Spot = readonly [y: number, z: number];
/** Tube du cadre, entre deux points vus de côté. */
const tube = ([y0, z0]: Spot, [y1, z1]: Spot, color: number, width = 0.09): Prim => {
  const length = Math.hypot(y1 - y0, z1 - z0);
  return box(0, (y0 + y1) / 2 - length / 2, (z0 + z1) / 2, width, length, width, color, { turn: [Math.atan2(z1 - z0, y1 - y0), 0, 0] });
};
const RIM = 0.44;
const bikeWheel: Model = [
  ...Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return box(0, Math.sin(a) * (RIM - 0.05) - 0.05, Math.cos(a) * (RIM - 0.05), 0.1, 0.1, 0.1, TIRE);
  }),
  ...[0, 1, 2].map((i) => box(0, -RIM + 0.08, 0, 0.0625, (RIM - 0.08) * 2, 0.0625, 0xd5dbe3, { turn: [(i / 3) * Math.PI, 0, 0] })), box(0, -0.07, 0, 0.19, 0.14, 0.14, 0x8f99a8),
];
const bicycle = (color: number): Car => {
  const [rear, front, crank, saddle, head, bars]: Spot[] = [[RIM, -0.75], [RIM, 0.85], [0.5, -0.2], [1.02, -0.36], [1, 0.6], [1.26, 0.54]];
  return {
    voxel: 0.0625, width: 0.7, length: 2.5, top: 35 / 3.6, push: 7, seat: { y: 0.74, z: -0.12 }, muscle: false, bike: true,
    axle: { x: 0, front: front[1], rear: rear[1], radius: RIM },
    wheel: bikeWheel,
    body: [
      tube(rear, crank, color), tube(rear, saddle, color), tube(crank, saddle, color, 0.11), tube(crank, head, color, 0.11), tube(saddle, head, color, 0.11), tube(front, head, 0xd5dbe3), tube(head, bars, 0xd5dbe3),
      box(0, 1.02, -0.38, 0.25, 0.09, 0.38, 0x5b3a26), box(0, 1.24, 0.52, 0.69, 0.07, 0.07, 0xd5dbe3), ...pair(box(0.32, 1.22, 0.47, 0.13, 0.1, 0.19, 0x5b3a26)), ball(0.17, 1.29, 0.52, 0.1, 0.1, 0.1, 0xf2c14e),
      // Panier d'osier, porte-bagages et feux
      box(0, 0.92, 0.88, 0.5, 0.32, 0.38, 0xc08a50), box(0, 1, 0.88, 0.38, 0.26, 0.26, 0, { cut: true }), box(0, 1.1, 0.88, 0.52, 0.0625, 0.4, 0x9a6936), box(0, 0.94, -0.78, 0.25, 0.0625, 0.44, 0x8f99a8), box(0, 0.8, 1.08, 0.13, 0.13, 0.07, 0xffe9a8, { glow: 'light' }), box(0, 0.86, -1.02, 0.13, 0.1, 0.07, 0xff3b30, { glow: 'light' }),
      ...pair(box(0.13, 0.46, -0.2, 0.13, 0.09, 0.19, 0x37414f)),
    ],
  };
};

/** Voiture rare provisoire : pour choisir son modèle, remplacer `body` et `wheel`, sans changer sa place dans `CARS`. */
const mystery = (color: number, { width, length, height, top, push, muscle }: Pick<Car, 'width' | 'length' | 'top' | 'push' | 'muscle'> & { height: number }): Car => {
  const [half, cabin] = [length / 2, height * 0.45];
  return {
    voxel: 0.125, width, length, top, push, muscle, seat: { y: height * 0.42, z: -0.6 },
    axle: { x: width / 2 - 0.12, front: half - 0.85, rear: 0.85 - half, radius: 0.375 },
    wheel: muscleWheel,
    body: [
      box(0, 0.25, 0, width, height - cabin, length, color), box(0, 0.25, 0, width + 0.02, 0.25, length + 0.02, COAL), box(0, 0.25 + height - cabin, -0.25, width - 0.25, cabin, length * 0.45, GLASS), box(0, 0.125 + height, -0.25, width - 0.25, 0.125, length * 0.42, color),
      ...pair(box(width / 2 - 0.3, height * 0.42, half, 0.38, 0.19, 0.125, 0xf4fbff, { glow: 'light' }), box(width / 2 - 0.3, height * 0.42, -half, 0.38, 0.19, 0.125, 0xff2a2a, { glow: 'light' })),
      ...textModel(['?'], 0.125, 0xffc531, { glow: 'light' }).map((p): Prim => ({ ...p, at: [p.at[0], p.at[1] + height + 0.25, p.at[2] - 0.25] })),
    ],
  };
};

const CITY_CARS: readonly Car[] = [0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f, 0xe9ecef].map(cityCar);
/** Elle ne dort pas en ville tous les jours. */
export const CAMARO = CITY_CARS.length;
const BICYCLES: readonly Car[] = [0x2f9e8f, 0xf2842b, 0xd8433f, 0xf5efe2].map(bicycle);
/** Un coupé bas, puis un grand tout-terrain : modèles provisoires. */
const MYSTERIES: readonly Car[] = [mystery(0x8b5cf6, { width: 2, length: 4.5, height: 1.25, top: 28, push: 16, muscle: true }), mystery(0x3fa77c, { width: 2.25, length: 4.75, height: 2, top: 23, push: 13, muscle: true })];
/** Tout ce qui se conduit. Le garage retient ce rang : on n'ajoute qu'à la fin. */
export const CARS: readonly Car[] = [...CITY_CARS, camaro, ...BICYCLES, ...MYSTERIES];
export const BIKES: readonly number[] = BICYCLES.map((_, i) => CAMARO + 1 + i);
export const RARES: readonly number[] = [CAMARO, ...MYSTERIES.map((_, i) => CAMARO + 1 + BICYCLES.length + i)];

export const parkedCar = ({ body, wheel, axle: { x, front, rear, radius } }: Car): Model => [
  ...body, ...[front, rear].flatMap((z) => (x === 0 ? [0] : [-1, 1]).flatMap((s) => place(wheel, s * x, radius, z))),
];

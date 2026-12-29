import { box, cyl, pair, place, round, type Model, type Prim } from '../core/model';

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
  /** Un moteur qui gronde. */
  muscle: boolean;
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
  voxel: 0.0625, width: 2, length: 4.75, top: 34, push: 19, seat: { y: 0.42, z: -0.85 }, muscle: true,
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

/** Du plus courant au plus rare. */
export const CARS: readonly Car[] = [0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f, 0xe9ecef].map(cityCar).concat(camaro);
/** La dernière : elle ne dort pas en ville tous les jours. */
export const CAMARO = CARS.length - 1;

/** Voiture à l'arrêt, d'un seul bloc. */
export const parkedCar = ({ body, wheel, axle: { x, front, rear, radius } }: Car): Model => [
  ...body, ...[front, rear].flatMap((z) => [-1, 1].flatMap((s) => place(wheel, s * x, radius, z))),
];

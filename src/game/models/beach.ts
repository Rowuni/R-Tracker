import { ball, box, cone, cyl, pair, round, type Model, type Prim } from '../core/model';

/** Ce que l'on trouve sur le sable. Tout regarde vers la mer, en +z. */

const [SAND, WET, CREAM, WOOD, IRON] = [0xe8cd8f, 0xd2b06c, 0xfffaf0, 0xb57a48, 0x5d6475];

export const SANDCASTLE: Model = [
  box(0, -0.25, 0, 1.75, 0.375, 1.5, WET), box(0, 0.125, 0, 1, 0.5, 0.75, SAND), box(0, 0.125, 0.4, 0.25, 0.25, 0.125, 0x9a7a45),
  ...[-0.6, 0.6].flatMap((x) => [-0.45, 0.45].flatMap((z) => [cyl(x, 0.125, z, 0.44, 0.625, 0.44, SAND), cone(x, 0.75, z, 0.44, 0.3, 0.44, WET)])), cyl(0, 0.625, 0, 0.5, 0.5, 0.5, SAND), cone(0, 1.125, 0, 0.5, 0.375, 0.5, WET),
  cyl(0, 1.4, 0, 0.0625, 0.5, 0.0625, WOOD), box(0.16, 1.7, 0, 0.25, 0.19, 0.0625, 0xd8433f),
  cyl(1.3, 0, 0.4, 0.38, 0.38, 0.38, 0x4a8fbf, { taper: 1.25 }), box(1.75, 0, 0.1, 0.13, 0.0625, 0.5, 0xf2b632),
];

export const deckchair = (color: number): Model => [
  ...pair(box(0.375, 0, 0, 0.09, 0.45, 1.1, WOOD, { turn: [0.12, 0, 0] })), ...[-2, -1, 0, 1, 2].map((i): Prim => box(i * 0.14, 0.4, 0.05, 0.14, 0.0625, 1, i % 2 ? CREAM : color, { turn: [-0.18, 0, 0] })),
  ...[-2, -1, 0, 1, 2].map((i): Prim => box(i * 0.14, 0.42, -0.62, 0.14, 0.8, 0.0625, i % 2 ? CREAM : color, { turn: [-0.55, 0, 0] })),
];

export const SURFBOARDS: Model = [[-0.85, 0x2f9e8f, 0xffc531, 0.06], [0, 0xf06a8a, CREAM, -0.05], [0.85, 0x4a8fbf, 0xf2842b, 0.1]].flatMap(([x, main, stripe, lean]) => [
  box(x, -0.25, 0, 0.5, 2.25, 0.125, main, { turn: [0, 0, lean] }), round(x - lean * 1.1, 1.75, 0, 0.5, 0.75, 0.125, main), box(x, -0.2, 0.06, 0.125, 2.4, 0.0625, stripe, { turn: [0, 0, lean] }),
]);

export const VOLLEY: Model = [
  ...pair(cyl(3.25, 0, 0, 0.19, 2.5, 0.19, 0xf2b632), box(3.25, 0, 0, 0.5, 0.125, 0.5, IRON)), box(0, 2.25, 0, 6.5, 0.125, 0.0625, CREAM), box(0, 1.25, 0, 6.5, 0.0625, 0.0625, CREAM),
  ...Array.from({ length: 13 }, (_, i) => box(-3 + i * 0.5, 1.25, 0, 0.0625, 1, 0.0625, 0xdfe5ea)), ...[1.5, 1.75, 2].map((y) => box(0, y, 0, 6.5, 0.0625, 0.0625, 0xdfe5ea)),
  ball(1.4, 0, 1.2, 0.5, 0.5, 0.5, CREAM), box(1.4, 0.22, 1.2, 0.52, 0.0625, 0.4, 0x4a8fbf),
];

export const PICNIC: Model = [
  box(0, 0, 0, 0.75, 0.44, 0.5, 0x4a8fbf), box(0, 0.44, 0, 0.8, 0.125, 0.56, CREAM), box(0, 0.56, 0, 0.5, 0.0625, 0.0625, IRON),
  ball(0.95, 0, 0.2, 0.62, 0.62, 0.62, 0xd8433f), box(0.95, 0.1, 0.2, 0.2, 0.44, 0.64, CREAM), box(0.95, 0.52, 0.2, 0.25, 0.13, 0.25, 0xffc531),
  box(-0.65, 0, 0.3, 0.13, 0.0625, 0.3, 0xf06a8a), box(-0.45, 0, 0.36, 0.13, 0.0625, 0.3, 0xf06a8a, { turn: [0, 0.3, 0] }),
];

export const DRIFTWOOD: Model = [
  cyl(0, -0.62, 0, 0.38, 1.75, 0.38, 0xb9a48a, { turn: [0, 0, 1.45] }), cyl(0.5, 0.1, 0.1, 0.19, 0.75, 0.19, 0xa8937a, { turn: [0.5, 0, -0.6] }),
  ball(-0.5, 0, 0.7, 0.25, 0.19, 0.25, 0xffd3df), ball(0.4, 0, 0.85, 0.19, 0.13, 0.19, CREAM), ...[0, 1, 2, 3, 4].map((i): Prim => box(1.1 + Math.sin(i * 1.257) * 0.16, 0, 0.6 + Math.cos(i * 1.257) * 0.16, 0.13, 0.0625, 0.13, 0xf2842b)), box(1.1, 0, 0.6, 0.19, 0.0625, 0.19, 0xf2842b),
];

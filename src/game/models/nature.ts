import { ball, box, cone, cyl, mix, pair, place, prism, round, type Model, type Prim } from '../core/model';

const TRUNK = 0x7a5236;

export const TREES: readonly Model[] = [
  // Feuillu
  [
    cyl(0, 0, 0, 0.5, 1.9, 0.5, TRUNK, { taper: 0.7}),
    ball(0, 1.4, 0, 3.1, 2.7, 3.1, 0x6fae4a),
    ball(0.7, 2.6, 0.4, 1.9, 1.7, 1.9, 0x86c257),
    ball(-0.7, 2.3, -0.3, 1.7, 1.5, 1.7, 0x5f9d43),
  ],
  // Sapin
  [
    cyl(0, 0, 0, 0.45, 1, 0.45, 0x6b452d),
    cone(0, 0.8, 0, 2.8, 2, 2.8, 0x2f7a58),
    cone(0, 1.9, 0, 2.2, 1.8, 2.2, 0x3a8b63),
    cone(0, 3, 0, 1.5, 1.6, 1.5, 0x4a9e70),
  ],
  // Cerisier
  [
    cyl(0, 0, 0, 0.42, 1.8, 0.42, 0x6a4a42, { taper: 0.7}),
    cyl(0.45, 1.3, 0, 0.22, 1, 0.22, 0x6a4a42, { turn: [0, 0, -0.7]}),
    ball(0, 1.8, 0, 2.6, 1.9, 2.6, 0xf6a5bf),
    ball(0.9, 2.2, 0.3, 1.7, 1.4, 1.7, 0xffc2d4),
    ball(-0.8, 2.3, -0.2, 1.5, 1.3, 1.5, 0xee8fae),
  ],
  // Bouleau d'automne
  [
    cyl(0, 0, 0, 0.32, 2.4, 0.32, 0xeae4d8),
    box(0, 0.8, 0.12, 0.2, 0.1, 0.1, 0x4d4742),
    ball(0, 1.8, 0, 2, 2.9, 2, 0xf0b23e),
    ball(0.4, 3, 0.2, 1.2, 1.4, 1.2, 0xf7c95c),
  ],
];

export const PALM: Model = [
  cyl(0, 0, 0, 0.42, 1.6, 0.42, 0xa9794f, { taper: 0.85 }),
  cyl(0.18, 1.5, 0, 0.36, 1.5, 0.36, 0xb58658, { taper: 0.8, turn: [0, 0, -0.18] }),
  ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = (i / 7) * Math.PI * 2;
    return ball(0.35 + Math.cos(a) * 0.95, 2.72, Math.sin(a) * 0.95, 2, 0.16, 0.62, i % 2 ? 0x4fa35a : 0x65b866, { turn: [0, -a, -0.32]});
  }),
  ...pair(ball(0.2, 2.62, 0.12, 0.28, 0.28, 0.28, 0x7a4b2c)),
];

export const BUSH: Model = [round(0, 0, 0, 1.3, 0.9, 1.1, 0x5f9d43), round(0.45, 0, 0.2, 0.8, 0.65, 0.8, 0x78b552)];
export const HYDRANGEA: Model = [
  round(0, 0, 0, 1.2, 0.8, 1, 0x4e8f4a),
  ...[[0, 0.62, 0], [0.35, 0.5, 0.3], [-0.35, 0.52, 0.25], [0.1, 0.45, -0.38]].map(([x, y, z], i) => ball(x, y, z, 0.42, 0.36, 0.42, [0x8fb4f5, 0xc7a0f0, 0xf5a9c9, 0x9ad0f0][i])),
];
export const ROCK: Model = [ball(0, -0.3, 0, 1.6, 1.3, 1.3, 0x9a9da6), ball(0.6, -0.2, 0.3, 0.9, 0.8, 0.8, 0x868a95)];
export const TUFT: Model = [cone(0, 0, 0, 0.12, 0.42, 0.12, 0x7cbf55), cone(0.12, 0, 0.05, 0.1, 0.32, 0.1, 0x6aad48, { turn: [0, 0, -0.3] }), cone(-0.1, 0, 0.06, 0.1, 0.3, 0.1, 0x8bcb62, { turn: [0, 0, 0.3] })];
export const flower = (color: number): Model => [cyl(0, 0, 0, 0.05, 0.3, 0.05, 0x5f9d43), ball(0, 0.26, 0, 0.26, 0.14, 0.26, color), ball(0, 0.32, 0, 0.1, 0.1, 0.1, 0xffe08a)];
export const REEDS: Model = [0, 1, 2, 3].flatMap((i) => [cyl(i * 0.22 - 0.3, -0.6, (i % 2) * 0.24, 0.05, 1.5 + (i % 3) * 0.2, 0.05, 0x7a9a4e), cyl(i * 0.22 - 0.3, 0.7 + (i % 3) * 0.2, (i % 2) * 0.24, 0.12, 0.34, 0.12, 0x7a4b2c)]);
export const LILY: Model = [cyl(0, 0, 0, 1, 0.06, 0.9, 0x5dab5a), ball(0.15, 0.05, 0.1, 0.32, 0.22, 0.32, 0xffb7cf)];
export const CLOUD: Model = [round(0, 0, 0, 9, 3, 5, 0xffffff), round(4, 0.2, 0.8, 6, 2.4, 4, 0xffffff), round(-4, 0, -0.5, 5, 2, 3.6, 0xffffff), round(1, 1.6, 0, 5, 2.6, 3.6, 0xffffff)];

export const LAMP: Model = [
  cyl(0, 0, 0, 0.4, 0.25, 0.4, 0x37414f),
  cyl(0, 0.2, 0, 0.14, 3, 0.14, 0x37414f),
  box(0, 3.15, 0, 0.55, 0.1, 0.55, 0x37414f),
  box(0, 3.25, 0, 0.42, 0.5, 0.42, 0xffe3a0, { glow: 'window' }),
  cone(0, 3.75, 0, 0.75, 0.35, 0.75, 0x37414f, { turn: [0, Math.PI / 4, 0] }),
];
export const BENCH: Model = [
  ...pair(box(0.7, 0, 0, 0.12, 0.45, 0.5, 0x37414f)),
  box(0, 0.42, 0.02, 1.9, 0.1, 0.55, 0xb57a48),
  box(0, 0.62, -0.26, 1.9, 0.36, 0.1, 0xa56b3c, { turn: [-0.15, 0, 0] }),
];
export const PARASOL: Model = [
  cyl(0, 0, 0, 0.1, 2.5, 0.1, 0xf0ead8),
  cone(0, 2, 0, 2.7, 0.75, 2.7, 0xff7f5c),
  cyl(0, 0.75, 0, 1.3, 0.1, 1.3, 0xfdf6e3),
  ...pair(cyl(1, 0, 0.2, 0.5, 0.48, 0.5, 0x8fc7b8)),
];
export const CRATE: Model = [
  box(0, 0, 0, 1, 1, 1, 0xc08a50),
  ...pair(box(0.44, 0, 0, 0.14, 1.03, 1.05, 0x9a6936)),
  box(0, 0.42, 0, 1.05, 0.14, 1.05, 0x9a6936),
];
export const BARREL: Model = [cyl(0, 0, 0, 0.8, 1.05, 0.8, 0x9a6238), cyl(0, 0.2, 0, 0.86, 0.1, 0.86, 0x4b5563), cyl(0, 0.76, 0, 0.86, 0.1, 0.86, 0x4b5563)];
export const MAILBOX: Model = [box(0, 0, 0, 0.12, 0.8, 0.12, 0x7a5236), box(0, 0.75, 0, 0.42, 0.4, 0.62, 0xf2b632), box(0, 0.9, 0.32, 0.28, 0.06, 0.03, 0x4a3b20), box(0.25, 0.95, -0.05, 0.05, 0.3, 0.18, 0xd8433f)];
export const FENCE: Model = [box(-0.75, 0, 0, 0.14, 0.9, 0.14, 0xf5efe2), box(0.75, 0, 0, 0.14, 0.9, 0.14, 0xf5efe2), box(0, 0.28, 0, 1.6, 0.12, 0.08, 0xf5efe2), box(0, 0.62, 0, 1.6, 0.12, 0.08, 0xf5efe2)];

export const FOUNTAIN: Model = [
  cyl(0, 0, 0, 7, 0.6, 7, 0xd9d3c5),
  cyl(0, 0.35, 0, 6.2, 0.3, 6.2, 0x5fc2dc),
  cyl(0, 0.3, 0, 1.1, 1.6, 1.1, 0xe7e1d3, { taper: 0.8 }),
  cyl(0, 1.8, 0, 3, 0.35, 3, 0xd9d3c5, { taper: 1.25 }),
  cyl(0, 2.06, 0, 3.1, 0.14, 3.1, 0x7fd6ea),
  // Un raton laveur de pierre, sa mandarine entre les pattes
  round(0, 2.15, 0, 0.9, 0.95, 0.8, 0xa9adb5),
  round(0, 2.95, 0.06, 0.95, 0.7, 0.75, 0xb7bbc3),
  ...pair(box(0.22, 3.2, 0.4, 0.26, 0.2, 0.16, 0x6f7480), cone(0.32, 3.55, 0, 0.26, 0.3, 0.2, 0x8a8f9a)),
  box(0, 3.05, 0.46, 0.26, 0.16, 0.16, 0xe7e1d3),
  ball(0, 2.45, 0.5, 0.36, 0.34, 0.36, 0xff8f2e),
  round(0.3, 2.2, -0.5, 0.34, 0.34, 0.5, 0x8a8f9a), round(0.38, 2.25, -0.8, 0.3, 0.3, 0.26, 0x6f7480),
];

export const LIGHTHOUSE: Model = [
  cyl(0, 0, 0, 6, 1.2, 6, 0x9a9da6),
  cyl(0, 1, 0, 4, 3, 4, 0xffffff, { taper: 0.93 }),
  cyl(0, 4, 0, 3.72, 2.6, 3.72, 0xd8433f, { taper: 0.93 }),
  cyl(0, 6.6, 0, 3.46, 2.6, 3.46, 0xffffff, { taper: 0.93 }),
  cyl(0, 9.2, 0, 3.2, 2.2, 3.2, 0xd8433f, { taper: 0.93 }),
  cyl(0, 11.4, 0, 4, 0.4, 4, 0x37414f),
  cyl(0, 11.8, 0, 2.2, 1.7, 2.2, 0xffe9a8, { glow: 'light' }),
  cone(0, 13.5, 0, 3, 1.6, 3, 0xd8433f),
  box(0, 1.2, 1.9, 1.1, 2, 0.4, 0x7a4b2c),
];

const CONTAINER_COLORS = [0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f, 0x8f6fb0, 0xe9ecef];
/** Conteneur fermé, portes vers +z, longueur 6. */
export const container = (kind: number, x = 0, y = 0, z = 0): Prim[] => {
  const color = CONTAINER_COLORS[kind % CONTAINER_COLORS.length];
  return [
    box(x, y, z, 2.5, 2.5, 6, color),
    ...[-2, -1, 0, 1, 2].flatMap((k) => [1, -1].map((s) => box(x + s * 1.25, y + 0.25, z + k * 1.2, 0.12, 2, 0.5, mix(color, 0x000000, 0.14)))),
    box(x, y + 0.25, z + 3, 2, 2, 0.12, mix(color, 0x000000, 0.22)), box(x, y + 0.25, z + 3.05, 0.25, 2, 0.12, 0xe9ecef),
  ];
};
/** Piles de conteneurs, serrées comme sur un vrai quai. */
export const containers = (kinds: readonly (readonly number[])[]): Model =>
  kinds.flatMap((stack, i) => stack.flatMap((kind, level) => container(kind, (i - (kinds.length - 1) / 2) * 2.75, level * 2.5)));

/** Portique de quai, à cheval sur ses rails : la flèche avance vers +z, au-dessus de l'eau. */
export const CRANE: Model = [
  ...pair(...[-2.5, 2.5].flatMap((z) => [box(3, 0, z, 0.75, 10, 0.75, 0xf2b632), box(3, 0, z, 1.25, 0.75, 1.5, 0x59626f)]), box(3, 5, 0, 0.5, 0.5, 5, 0xd99e1f)),
  ...[-2.5, 2.5].map((z) => box(0, 9.5, z, 6.75, 0.75, 0.75, 0xf2b632)),
  box(0, 10.25, 4, 1.5, 1, 20, 0xf2b632), box(0, 11.25, 4, 0.5, 0.25, 20, 0xd99e1f),
  box(0, 11.25, -1, 0.5, 3.5, 0.5, 0xf2b632), box(0, 13, 4.5, 0.25, 0.25, 11, 0x59626f, { turn: [0.28, 0, 0] }),
  box(0, 9.75, -5.5, 2.5, 2, 2, 0x59626f),
  box(1.75, 8.25, 3.5, 1.75, 1.75, 1.75, 0xffffff), box(1.75, 8.75, 4.4, 1.25, 0.75, 0.25, 0x9fdcf0, { glow: 'window' }),
  ...container(3, 0, 7.25, 10), ...pair(box(0.6, 9.75, 10, 0.12, 0.5, 0.12, 0x32313f)),
];

/** Cargo à quai, étrave vers +x. */
export const CARGO: Model = [
  box(-1, -2, 0, 34, 4.25, 8, 0x2f4d7e), box(-1, -2, 0, 34.25, 1.25, 8.25, 0xc94f45),
  box(17.5, -2, 0, 3, 4.75, 6, 0x2f4d7e), box(19.5, -1, 0, 2, 4.5, 3, 0x2f4d7e), box(-1, 2.25, 0, 33.5, 0.25, 7.5, 0xb9bfca),
  ...[1, -1].map((s) => box(-1, 2.25, s * 3.85, 34, 0.75, 0.25, 0xffffff)),
  box(-14, 2.25, 0, 5, 5, 6.5, 0xffffff), box(-14, 7.25, 0, 5.5, 0.5, 8, 0xe9ecef), box(-11.5, 5.5, 0, 0.25, 1, 5.5, 0x9fdcf0, { glow: 'window' }),
  ...[3.25, 5.5].flatMap((y) => [1, -1].map((s) => box(-14, y, s * 3.25, 3.5, 0.75, 0.25, 0xffd27a, { glow: 'window' }))),
  cyl(-15.5, 7.75, 0, 1.75, 2.25, 1.75, 0xf2842b), cyl(-15.5, 9.25, 0, 1.85, 0.5, 1.85, 0x32313f), box(-13, 7.75, 0, 0.25, 3, 0.25, 0xe9ecef),
  ...[0, 1, 2].flatMap((i) => [0, 1].flatMap((level) => [-1, 1].flatMap((s) => (level === 1 && (i + s) % 2 === 0 ? [] : place(container(i * 2 + level + (s > 0 ? 1 : 0)), -5.5 + i * 6.5, 2.5 + level * 2.5, s * 1.5, Math.PI / 2))))),
];

const sail = (color: number): Prim[] => Array.from({ length: 12 }, (_, i) => box(0, 1.75 + i * 0.4, -0.3 - (12 - i) * 0.11, 0.12, 0.42, (12 - i) * 0.23, i % 4 === 1 ? color : 0xfffaf0));
/** Voilier au mouillage, étrave vers +z. */
export const sailboat = (color: number): Model => [
  round(0, -0.7, 0, 1.9, 1.5, 5, color), box(0, 0.5, -0.1, 1.4, 0.25, 4, 0xc79a63), box(0, 0.7, 0.7, 1, 0.45, 1.3, 0xffffff), box(0, 0.8, 0.7, 1.05, 0.2, 0.9, 0x9fdcf0, { glow: 'window' }),
  cyl(0, 0.5, -0.1, 0.16, 6.6, 0.16, 0xe9ecef), box(0, 1.55, -1.5, 0.14, 0.14, 2.9, 0xe9ecef), ...sail(color),
];
export const BUOY: Model = [cyl(0, -0.3, 0, 1, 0.7, 1, 0xff6b4a), cone(0, 0.4, 0, 0.8, 1.1, 0.8, 0xffffff), ball(0, 1.4, 0, 0.3, 0.3, 0.3, 0xffd166, { glow: 'light' })];
export const BOLLARD: Model = [cyl(0, 0, 0, 0.4, 0.55, 0.4, 0x37414f), cyl(0, 0.5, 0, 0.62, 0.18, 0.62, 0x37414f)];
export const TENT: Model = [prism(0, 0, 0, 3.4, 2.2, 2.8, 0x5ba3a0), prism(0.2, 0, 0, 3.4, 1.7, 1.4, 0x35504f)];

/** Entrepôt du port, façade vers -z. */
export const WAREHOUSE: Model = [
  box(0, 0, 0, 14, 5, 9, 0xb8554a), box(0, 0, 0, 14.5, 0.5, 9.5, 0x8f8a80),
  ...[-1, 1].map((s) => prism(s * 3.5, 5, 0, 9.5, 2, 7, s > 0 ? 0x59626f : 0x6b7582, { turn: [0, Math.PI / 2, 0] })),
  ...[-3.5, 3.5].flatMap((x) => [box(x, 0, -4.5, 4, 3.75, 0.5, 0xe9ecef), ...[0.75, 1.75, 2.75].map((y) => box(x, y, -4.55, 4, 0.25, 0.5, 0xc3c9d0))]),
  box(0, 0, -4.5, 1.25, 2.5, 0.5, 0x37414f), ...[-1, 1].flatMap((s) => [-2, 2].map((z) => box(s * 7, 2.25, z, 0.5, 1.25, 1.75, 0xffd27a, { glow: 'window' }))),
];

/** Cabine de plage rayée. */
export const cabin = (color: number): Model => [
  ...Array.from({ length: 8 }, (_, i) => box(-0.875 + i * 0.25, 0.25, 0, 0.25, 2, 1.75, i % 2 ? 0xfffaf0 : color)),
  box(0, 0, 0, 2.25, 0.25, 2, 0xb58658), prism(0, 2.25, 0, 2.25, 1, 2.5, mix(color, 0x2b3347, 0.2), { turn: [0, Math.PI / 2, 0] }), box(0, 0.25, 0.85, 0.75, 1.6, 0.25, mix(color, 0x2b3347, 0.35)),
];
export const beachParasol = (color: number): Model => [
  cyl(0, 0, 0, 0.1, 2.3, 0.1, 0xf0ead8), cone(0, 1.85, 0, 2.6, 0.7, 2.6, color), cone(0, 2.2, 0, 1.3, 0.36, 1.3, 0xfffaf0),
];
export const towel = (color: number): Model => [0, 1, 2, 3, 4, 5].map((i) => box(0, 0, -0.75 + i * 0.3, 0.9, 0.06, 0.3, i % 2 ? 0xfffaf0 : color));
/** Grande roue : le pied, puis la roue et ses nacelles, qui tournent. */
export const WHEEL = { radius: 6, hub: 7.75, cabins: 8 } as const;
export const WHEEL_STAND: Model = [
  ...[-1.5, 1.5].flatMap((z) => pair(box(1.75, 0, z, 0.4, 8.2, 0.4, 0xfffaf0, { turn: [0, 0, 0.43] }))), box(0, 7.5, 0, 0.6, 0.6, 3.6, 0xf2842b), box(0, 0, 0, 8, 0.4, 4, 0xc79a63), box(3, 0.4, 1, 1.5, 2, 1.5, 0x2f9e8f), box(3, 2.4, 1, 1.9, 0.25, 1.9, 0xfffaf0),
];
export const WHEEL_RIM: Model = [
  ...Array.from({ length: 48 }, (_, i): Prim => {
    const a = (i / 48) * Math.PI * 2;
    return box(Math.cos(a) * WHEEL.radius, Math.sin(a) * WHEEL.radius - 0.12, 0, 0.25, 0.25, 0.5, i % 3 ? 0xfffaf0 : 0xffcb3d, i % 3 ? {} : { glow: 'light' });
  }),
  ...Array.from({ length: WHEEL.cabins / 2 }, (_, i) => box(0, -WHEEL.radius, 0, 0.2, WHEEL.radius * 2, 0.2, 0xfffaf0, { turn: [0, 0, (i / WHEEL.cabins) * Math.PI * 2] })),
];
export const gondola = (color: number): Model => [box(0, -1.6, 0, 1.3, 0.7, 1.1, color), box(0, -0.35, 0, 1.4, 0.2, 1.2, color), ...pair(box(0.55, -0.95, 0, 0.12, 0.65, 0.9, 0xfffaf0)), box(0, -0.2, 0, 0.12, 0.25, 0.12, 0x59626f)];

/** Abribus, ouvert vers +z. */
export const BUS_STOP: Model = [
  ...pair(box(1.6, 0, -0.5, 0.12, 2.4, 0.12, 0x37414f), box(1.6, 0, 0.5, 0.12, 2.4, 0.12, 0x37414f)), box(0, 2.4, 0, 3.8, 0.15, 1.6, 0x2f9e8f), box(0, 0.5, -0.55, 3.1, 1.6, 0.08, 0xbfe9f5),
  box(0, 0.45, -0.2, 2.4, 0.1, 0.45, 0xb57a48), ...pair(box(1, 0, -0.2, 0.1, 0.45, 0.4, 0x37414f)),
  cyl(2.3, 0, 0.4, 0.12, 2.6, 0.12, 0x37414f), box(2.3, 2.3, 0.4, 0.7, 0.7, 0.12, 0x2f5fa8), box(2.3, 2.45, 0.47, 0.42, 0.35, 0.06, 0xfffaf0),
];
/** Kiosque à glaces de la promenade. */
export const KIOSK: Model = [
  box(0, 0, 0, 2.75, 1.1, 2.25, 0xff8fab), box(0, 1.1, 0, 3, 0.15, 2.5, 0xfffaf0), box(0, 1.25, -0.9, 2.75, 1.25, 0.25, 0xffd3df), ...pair(box(1.25, 1.25, 0.9, 0.2, 1.25, 0.2, 0xfffaf0)),
  ...[-3, -2, -1, 0, 1, 2, 3].map((i) => box(i * 0.45, 2.5, 0, 0.45, 0.2, 3, i % 2 ? 0xff8fab : 0xfffaf0)),
  cone(0, 2.75, 0, 0.9, 1.2, 0.9, 0xd9a566, { turn: [Math.PI, 0, 0] }), ball(0, 3.7, 0, 1.1, 0.9, 1.1, 0xfff1d6), ball(0, 4.3, 0, 0.8, 0.7, 0.8, 0xff8fab),
];
/** Massif planté, bordé de pierre. */
export const flowerbed = (w: number, d: number): Model => [box(0, 0, 0, w, 0.4, d, 0xcfc6b4), box(0, 0.1, 0, w - 0.5, 0.4, d - 0.5, 0x7ab552)];

/** Travée du pont, longue de 6 le long de x : garde-corps et poutres. */
export const BRIDGE_SPAN = 6;
export const BRIDGE_RAIL: Model = [
  box(0, 0, 0, BRIDGE_SPAN, 0.5, 0.5, 0x8f3f38), box(0, 1.1, 0, BRIDGE_SPAN, 0.2, 0.25, 0xd9544a), ...[-2, 0, 2].map((x) => box(x, 0.4, 0, 0.2, 0.8, 0.2, 0xd9544a)),
];
/** Portique rouge du pont, à cheval sur la route ; `span` : écart entre ses pieds. */
export const bridgeGate = (span: number): Model => [
  ...[-1, 1].flatMap((s) => [box(0, -4, (s * span) / 2, 1.25, 15, 1.25, 0xd9544a), box(0, 11, (s * span) / 2, 1.5, 0.5, 1.5, 0x8f3f38), box(0, -4, (s * span) / 2, 2.25, 4, 2.25, 0x9a9da6)]),
  box(0, 8.75, 0, 0.75, 1, span, 0xd9544a), box(0, 6.25, 0, 0.5, 0.5, span, 0xd9544a),
];
/** Haubans : du haut du portique au tablier, vers +x et -x. */
export const bridgeCables = (span: number): Model => [-1, 1].flatMap((s) => [-1, 1].flatMap((side) => [6, 11, 16].map((reach) => {
  const length = Math.hypot(reach, 9.5);
  return box((side * reach) / 2, 5.6 - length / 2, (s * span) / 2, 0.15, length, 0.15, 0xf3e6cd, { turn: [0, 0, side * Math.atan2(reach, 9.5)] });
})));

export const LOG: Model = [cyl(0, 0.02, 0, 0.5, 1.9, 0.5, 0x8a5f3e, { turn: [0, 0, Math.PI / 2] }), ...pair(box(0.93, 0.8, 0, 0.06, 0.32, 0.32, 0xd9b98a))];
export const CAMPFIRE: Model = [
  ...[0, 1, 2, 3, 4, 5].map((i) => ball(Math.cos(i * 1.05) * 0.7, 0, Math.sin(i * 1.05) * 0.7, 0.4, 0.3, 0.4, 0x8d8a86)),
  cone(0, 0.05, 0, 0.8, 1.2, 0.8, 0xff9a3d, { glow: 'light' }), cone(0, 0.05, 0, 0.45, 0.8, 0.45, 0xffe08a, { glow: 'light' }),
];

/** Vélo vu de côté, le guidon vers +x : deux roues ajourées pour qu'on le reconnaisse de loin. */
const bicycle = (z: number, color: number): Model => [
  ...[-0.7, 0.7].flatMap((x) => [
    box(x, 0, z, 0.5, 0.125, 0.125, 0x37414f), box(x, 0.875, z, 0.5, 0.125, 0.125, 0x37414f),
    ...[-1, 1].flatMap((s) => [box(x + s * 0.44, 0.25, z, 0.125, 0.5, 0.125, 0x37414f), box(x + s * 0.32, 0.125, z, 0.125, 0.125, 0.125, 0x37414f), box(x + s * 0.32, 0.75, z, 0.125, 0.125, 0.125, 0x37414f)]),
    box(x, 0.44, z, 0.125, 0.125, 0.2, 0xe9ecef),
  ]),
  box(-0.35, 0.44, z, 0.7, 0.125, 0.125, color), box(0.05, 0.95, z, 0.9, 0.125, 0.125, color), box(0.6, 0.45, z, 0.125, 0.95, 0.125, color), box(-0.3, 0.44, z, 0.125, 0.8, 0.125, color), box(0.18, 0.4, z, 0.125, 0.72, 0.125, color, { turn: [0, 0, -0.75] }),
  box(-0.32, 1.2, z, 0.4, 0.125, 0.25, 0x5b3a26), box(0.6, 1.35, z, 0.125, 0.125, 0.62, 0x5b3a26), box(0.85, 1.05, z, 0.3, 0.3, 0.4, 0xc08a50),
];

/** Ce qui remplit les vides entre deux façades, large de 2,5 au plus. */
export const GAPS: readonly Model[] = [
  // Haie et portillon
  [round(-0.8, 0, 0, 0.95, 1.2, 0.7, 0x5f9d43), round(0.8, 0, 0, 0.95, 1.2, 0.7, 0x5f9d43), box(0, 0.12, 0, 0.7, 0.9, 0.12, 0xf5efe2), box(0, 0.45, 0.06, 0.7, 0.12, 0.12, 0xd8cfb8)],
  // Vélos attachés
  [...bicycle(0.3, 0x2f9e8f), ...bicycle(-0.4, 0xf2842b)],
  // Bacs de tri
  [[-0.75, 0x2f9e8f], [0, 0xf2b632], [0.75, 0x4a8fbf]].flatMap(([x, color]) => [box(x, 0.1, 0, 0.6, 0.95, 0.62, color), box(x, 1.05, 0.02, 0.68, 0.12, 0.72, mix(color, 0x2b3347, 0.35))]),
  // Jardinière et son arbuste
  [box(0, 0, 0, 2, 0.5, 0.9, 0xcfc6b4), round(0, 0.4, 0, 1.6, 0.9, 0.8, 0x5f9d43), ...[-0.5, 0, 0.5].map((x, i) => ball(x, 1.1, 0.2, 0.32, 0.28, 0.32, [0xff8fab, 0xffd166, 0xffffff][i]))],
  // Caisses et tonneau, comme derrière une boutique
  [box(-0.6, 0, 0, 0.9, 0.9, 0.9, 0xc08a50), box(-0.6, 0.38, 0, 0.95, 0.14, 0.95, 0x9a6936), box(-0.5, 0.9, 0.05, 0.62, 0.6, 0.62, 0xb57a48), cyl(0.55, 0, 0.1, 0.75, 1, 0.75, 0x9a6238), cyl(0.55, 0.6, 0.1, 0.8, 0.12, 0.8, 0x4b5563)],
];

/** Fonds de cour, larges de 6 au plus. */
export const YARDS: readonly Model[] = [
  // Potager
  [box(0, 0, 0, 5, 0.3, 3, 0x9a6936), box(0, 0.05, 0, 4.7, 0.3, 2.7, 0x6b4a32), ...[-1.75, -0.6, 0.6, 1.75].flatMap((x, i) => [-0.9, 0, 0.9].map((z) => round(x, 0.3, z, 0.55, 0.4, 0.55, [0x7ab552, 0x4e8f4a, 0xf2842b, 0x93c965][i])))],
  // Table de pique-nique
  [box(0, 0.75, 0, 2.6, 0.12, 1.1, 0xb57a48), ...[-0.95, 0.95].flatMap((z) => [box(0, 0.42, z, 2.6, 0.1, 0.4, 0xa56b3c)]), ...pair(box(0.95, 0, 0, 0.14, 0.75, 1.9, 0x7a5236)), cyl(0.4, 0.87, 0, 0.5, 0.2, 0.5, 0xd8433f), cyl(0, 0.8, 0, 0.1, 1.9, 0.1, 0xf0ead8), cone(0, 2.4, 0, 2.6, 0.7, 2.6, 0x5ba3a0)],
  // Cabanon
  [box(0, 0, 0, 2.75, 2.25, 2.25, 0xa9794f), prism(0, 2.25, 0, 3.25, 1.1, 2.75, 0x5b7184), box(0, 0, 1.1, 0.9, 1.75, 0.2, 0x7a5236), box(0.9, 1, 1.1, 0.5, 0.5, 0.2, 0x9fdcf0, { glow: 'window' }), box(2, 0, 0, 1, 0.9, 1.75, 0x8a5f3e), ...[0, 1, 2].map((i) => cyl(2, 0.1 + i * 0.26, 0.86, 0.26, 0.1, 0.26, 0xd9b98a, { turn: [Math.PI / 2, 0, 0] }))],
  // Linge qui sèche
  [...pair(box(2.2, 0, 0, 0.14, 2, 0.14, 0xf0ead8)), box(0, 1.85, 0, 4.4, 0.06, 0.06, 0xe9ecef), ...[-1.5, -0.6, 0.4, 1.4].map((x, i) => box(x, 0.95 - (i % 2) * 0.2, 0, 0.7, 0.9 + (i % 2) * 0.2, 0.06, [0xd9655b, 0xfffaf0, 0x4a8fbf, 0xf2b632][i]))],
  // Balançoire
  [...pair(...[-0.6, 0.6].map((z) => box(1.6, 0, z, 0.16, 2.4, 0.16, 0xd9655b, { turn: [z > 0 ? -0.22 : 0.22, 0, 0] }))), box(0, 2.3, 0, 3.5, 0.16, 0.16, 0xd9655b), ...pair(...[-0.25, 0.25].map((d) => box(0.75 + d, 0.6, 0, 0.05, 1.7, 0.05, 0xe9ecef)), box(0.75, 0.55, 0, 0.6, 0.1, 0.35, 0x7a5236))],
];

/** Étal du marché, ouvert vers +z. */
/** Marchepied derrière l'étal : sans lui, la marchande disparaîtrait derrière son comptoir. */
export const STALL_STEP = { z: -0.4, height: 0.375 } as const;
export const STALL: Model = [
  box(0, 0, STALL_STEP.z, 2.75, STALL_STEP.height, 0.75, 0x7a5236), box(0, STALL_STEP.height - 0.125, STALL_STEP.z, 2.75, 0.125, 0.75, 0xb98a5e),
  box(0, 0, 0.35, 3.25, 0.9, 0.9, 0xa5714a), box(0, 0.9, 0.35, 3.5, 0.12, 1.1, 0xd9b98a), ...pair(box(1.6, 0, -0.85, 0.15, 2.9, 0.15, 0xfffaf0), box(1.6, 2.35, -0.35, 0.15, 0.15, 1.1, 0xfffaf0, { turn: [-0.5, 0, 0] })),
  ...[-3, -2, -1, 0, 1, 2, 3].map((i) => box(i * 0.55, 2.7, 0, 0.55, 0.15, 2.3, i % 2 ? 0x7d4fb3 : 0xfffaf0, { turn: [0.12, 0, 0] })),
  ...[-1.15, -0.4].flatMap((x, i) => [box(x, 1, 0.4, 0.65, 0.15, 0.6, 0x7a5236), ...[0, 1, 2, 3].map((k) => ball(x - 0.15 + (k % 2) * 0.3, 1.1, 0.25 + Math.floor(k / 2) * 0.28, 0.27, 0.25, 0.27, i ? 0xf2842b : 0x7d4fb3))]),
  box(0.45, 1, 0.4, 0.55, 0.3, 0.45, 0xd8433f), box(1.15, 1, 0.4, 0.6, 0.2, 0.5, 0x1f8f80), box(1.15, 1.2, 0.4, 0.6, 0.15, 0.5, 0xffc531),
];

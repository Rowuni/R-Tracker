import type { Dress } from '../core/kit';
import { ball, box, cone, cyl, mix, pair, round, type Model, type Prim } from '../core/model';
import type { Season } from '../season';
import { POOL } from './home';
import { BUSH, TREES, flower } from './nature';

/** Ce que chaque saison change aux plantes. L'été est la ville telle qu'elle est dessinée ; les autres partent d'elle. */

/** Verts des feuilles, des haies et des herbes. Sapins, buis et palmiers n'y sont pas : ils ne changent jamais. */
const LEAVES = [0x6fae4a, 0x86c257, 0x5f9d43, 0x78b552, 0x7ab552, 0x7cbf55, 0x6aad48, 0x8bcb62, 0x7a9a4e, 0x7fb552, 0x9acb66, 0x8fc25c, 0x74a94a, 0x93c965, 0x8cc65f];
const AUTUMN = [0xd9772b, 0xe8a33a, 0xc4502c, 0xd68f2e, 0xb9812f];
const recolor = (change: (color: number, i: number) => number): Dress['colors'] => new Map(LEAVES.map((color, i) => [color, change(color, i)]));

const BARK = 0x7a5236;
const SNOW = 0xf4f8fc;

/** Un arbre nu : ses branches partent en étoile, un peu de neige au bout. */
function bare(trunk: number, height: number, thick: number): Model {
  const limbs = [0, 1, 2, 3, 4, 5].flatMap((i): Prim[] => {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const [low, reach] = [height * (0.62 + (i % 3) * 0.13), 0.75 + (i % 2) * 0.35];
    const [x, z] = [Math.sin(a), Math.cos(a)];
    return [
      ...[0.35, 0.7, 1].map((t) => box(x * reach * t, low + t * 0.75, z * reach * t, 0.25, 0.5, 0.25, trunk)),
      ball(x * reach * 1.05, low + 1.05, z * reach * 1.05, 0.7, 0.4, 0.7, SNOW),
    ];
  });
  return [cyl(0, 0, 0, thick, height + 0.6, thick, trunk, { taper: 0.6 }), ...limbs, ball(0, height + 0.45, 0, 0.75, 0.45, 0.75, SNOW)];
}

/** Le même arbre, d'une autre couleur : un tronc, puis des boules de feuilles. */
const leafy = (model: Model, colors: readonly number[]): Model => {
  let next = 0;
  return model.map((prim) => (prim.kind === 'ball' ? { ...prim, color: colors[next++ % colors.length] } : prim));
};

const CHERRIES: Model = [[1.2, 1.9, 0.5], [-0.9, 1.9, 0.9], [0.2, 2.2, 1.2], [-1.2, 2.5, -0.3], [1.1, 2.6, -0.5], [-0.2, 1.9, -1.2], [0.5, 3.2, 0.5]].map(([x, y, z]) => ball(x, y, z, 0.3, 0.3, 0.3, 0xc22f3d));
/** Houx : des baies rouges à la place des fleurs. */
const HOLLY: Model = [
  round(0, 0, 0, 1.2, 0.8, 1, 0x2f6b45), round(0.2, 0.2, 0.1, 0.8, 0.7, 0.75, 0x3a7d52),
  ...[[0.55, 0.45, 0.25], [-0.5, 0.4, 0.3], [0.15, 0.5, 0.5], [-0.2, 0.6, -0.42], [0.5, 0.6, -0.2], [-0.35, 0.65, 0.1]].map(([x, y, z]) => ball(x, y, z, 0.2, 0.2, 0.2, 0xd8323f)),
];
/** Sapin illuminé, à la place des buis taillés de la place. */
const LIT_FIR: Model = [
  cyl(0, 0, 0, 0.45, 0.6, 0.45, 0x6b452d), cone(0, 0.4, 0, 2.5, 1.7, 2.5, 0x2f7a58), cone(0, 1.4, 0, 1.9, 1.5, 1.9, 0x3a8b63), cone(0, 2.4, 0, 1.25, 1.3, 1.25, 0x4a9e70),
  ...[[0.95, 0.75, 0], [0.85, 0.7, 2.1], [0.95, 0.75, 4.2], [0.7, 1.65, 1], [0.7, 1.7, 3.1], [0.7, 1.65, 5.2], [0.45, 2.55, 0.4], [0.45, 2.6, 2.5], [0.45, 2.55, 4.6]].map(([r, y, a], i) => ball(Math.sin(a) * r, y, Math.cos(a) * r, 0.28, 0.28, 0.28, [0xffd166, 0xff6b6b, 0x7fd0ff][i % 3], { glow: 'light' })),
  box(0, 3.6, 0, 0.25, 0.5, 0.25, 0xffe08a, { glow: 'light' }), box(0, 3.75, 0, 0.6, 0.2, 0.25, 0xffe08a, { glow: 'light' }),
];
/** Bassin d'un espace vert, gelé. La glace dépasse de 25 cm : plus basse, on marcherait au travers. */
const RINK: Model = [
  cyl(-0.75, -0.75, 0, 7.5, 1, 5.75, SNOW), cyl(2, -0.75, 0.5, 5.25, 1, 4.75, SNOW), cyl(-2.5, -0.75, -0.5, 4.5, 1, 5, SNOW),
  cyl(-0.75, -0.75, 0, 6.75, 1, 5, 0xc3e4f1), cyl(2, -0.75, 0.5, 4.5, 1, 4, 0xc3e4f1), cyl(-2.5, -0.75, -0.5, 3.75, 1, 4.25, 0xb4dbec),
];
/** La piscine du renard, gelée elle aussi ; sa bouée est rentrée pour l'hiver. */
const FROZEN_POOL: Model = POOL.slice(0, -4).map((prim) => {
  const ice = { 0x63cbe0: 0xc3e4f1, 0x7fd8ea: 0xdcf0f8 }[prim.color];
  return ice === undefined ? prim : { ...prim, color: ice, at: [prim.at[0], prim.at[1] + 0.0625, prim.at[2]], size: [prim.size[0], prim.size[1] + 0.125, prim.size[2]] };
});
const flowers = (colors: readonly [number, number, number]): Record<string, Model> => Object.fromEntries(colors.map((color, i) => [`flower:${i}`, flower(color)]));
/** Clés d'un même pommier, dans un espace vert et chez le renard. */
const orchard = (model: Model): Record<string, Model> => ({ 'green:apple': model, 'hub:home-apple': model });

export const DRESSES: Readonly<Record<Season, Dress>> = {
  summer: { snow: 0, colors: new Map(), models: { 'tree:2': [...leafy(TREES[2], [0x5f9d43, 0x78b552, 0x6fae4a]), ...CHERRIES] } },
  spring: {
    snow: 0, colors: recolor((color) => mix(color, 0xb4e36a, 0.3)),
    models: { ...flowers([0xff6f91, 0xffc93c, 0xb58cff]) },
  },
  autumn: {
    snow: 0, colors: recolor((color, i) => mix(color, AUTUMN[i % AUTUMN.length], 0.82)),
    // Plus ternes que les arbres : trop vifs, les buissons passeraient pour des citrouilles
    models: { bush: BUSH.map((prim, i) => ({ ...prim, color: [0x8f8242, 0xa39450][i] })), 'tree:2': leafy(TREES[2], [0xb23a35, 0xd2553a, 0x9c2f35]), ...flowers([0xc86fc9, 0xf2902f, 0xf3dfae]) },
  },
  winter: {
    // Les grappes de glycine deviennent des glaçons
    snow: 1, colors: new Map([...recolor((color) => mix(color, 0x8ea79c, 0.5)), [0xb28dff, 0xbfe2f2], [0xc7a0f0, 0xe2f2fa]]),
    models: {
      'tree:0': bare(BARK, 2.5, 0.5), 'tree:2': bare(0x5f4540, 2.3, 0.45), 'tree:3': bare(0xe4ddd0, 2.7, 0.4), ...orchard(bare(BARK, 2, 0.45)),
      hydrangea: HOLLY, 'green:lake': RINK, 'hub:pool': FROZEN_POOL, ...Object.fromEntries([0, 1, 2, 3].map((i) => [`hub:topiary:${i}`, LIT_FIR])), ...flowers([0xe86a92, 0xfafcff, 0xc2447a]),
    },
  },
};

/** Herbe, puis ce qui la tache ici et là ; neige et sable du rivage. */
export const GROUND: Readonly<Record<Season, { grass: readonly number[]; specks: readonly number[]; dusting: number }>> = {
  summer: { grass: [0x8ac25d, 0x7fb956, 0x95ca66], specks: [], dusting: 0 },
  spring: { grass: [0x8ccc5a, 0x80c352, 0x9cd76a], specks: [0xf6bccd, 0xf4e58a], dusting: 0 },
  autumn: { grass: [0xa9a552, 0x9c9a4a, 0xb8ae5c], specks: [0xd9772b, 0xe8a33a, 0xb8472c], dusting: 0 },
  winter: { grass: [0xf1f6fb, 0xe6eef6, 0xfbfdff], specks: [], dusting: 0.5 },
};

/** Deux oreilles et une queue : le renard a son bonhomme de neige. */
export function snowman(fox: boolean): Model {
  return [
    ball(0, -0.1, 0, 1.4, 1.2, 1.4, SNOW), ball(0, 0.85, 0, 1, 0.9, 1, SNOW), ball(0, 1.5, 0, 0.8, 0.75, 0.8, SNOW),
    ...pair(box(0.16, 1.9, 0.36, 0.125, 0.125, 0.125, 0x2b3347), box(0.65, 1.1, 0, 0.7, 0.1, 0.1, 0x6b452d, { turn: [0, 0, 0.5] })), box(0, 1.75, 0.5, 0.125, 0.125, 0.4, 0xf2842b),
    ...[0.95, 1.2].map((y) => box(0, y, 0.5, 0.125, 0.125, 0.125, 0x2b3347)), cyl(0, 1.5, 0, 0.75, 0.2, 0.75, 0xd8433f), box(0.25, 1.1, 0.42, 0.2, 0.5, 0.125, 0xd8433f),
    ...(fox
      ? [...pair(cone(0.24, 2.1, 0, 0.3, 0.45, 0.2, 0xe8722a)), round(0, 0.1, -0.85, 0.4, 0.45, 0.8, 0xe8722a), ball(0, 0.35, -1.25, 0.35, 0.35, 0.35, 0xfffaf0)]
      : [cyl(0, 2.15, 0, 0.9, 0.1, 0.9, 0x2b3347), cyl(0, 2.2, 0, 0.55, 0.45, 0.55, 0x2b3347), cyl(0, 2.25, 0, 0.6, 0.12, 0.6, 0xd8433f)]),
  ];
}
export const IGLOO: Model = [
  ball(0, -1.5, 0, 3.4, 3.2, 3.4, 0xe9f2f9), ...[0.45, 0.95].map((y) => cyl(0, y, 0, 3.4 - y * 0.9, 0.0625, 3.4 - y * 0.9, 0xc9dcea)),
  cyl(0, 0, 1.6, 1.5, 1.1, 1.2, 0xe9f2f9), box(0, 0, 1.9, 0.8, 0.9, 1.2, 0, { cut: true }), box(0, 0, 1.2, 0.8, 0.9, 0.2, 0x2b3347),
];
export const SLED: Model = [
  ...pair(box(0.35, 0.05, 0, 0.1, 0.1, 1.9, 0xd8433f), box(0.35, 0.1, 0.95, 0.1, 0.35, 0.1, 0xd8433f), box(0.35, 0.1, -0.5, 0.1, 0.2, 0.1, 0xd8433f), box(0.35, 0.1, 0.4, 0.1, 0.2, 0.1, 0xd8433f)),
  ...[-0.3, 0, 0.3].map((x) => box(x, 0.3, -0.05, 0.25, 0.1, 1.5, 0xc79a63)),
];
export const TULIPS: Model = [box(0, -0.2, 0, 2.6, 0.35, 0.9, 0x6b4a32), ...Array.from({ length: 14 }, (_, i): Prim[] => {
  const [x, z] = [-1.1 + (i % 7) * 0.37, i < 7 ? -0.2 : 0.2];
  return [box(x, 0.1, z, 0.0625, 0.45, 0.0625, 0x4e8f4a), round(x, 0.5, z, 0.22, 0.32, 0.22, [0xff5d73, 0xffc93c, 0xff9ec7, 0xb06cff][(i * 3) % 4])];
}).flat()];
export const BLANKET: Model = [
  ...Array.from({ length: 16 }, (_, i) => box(-0.9 + (i % 4) * 0.6, 0, -0.9 + Math.floor(i / 4) * 0.6, 0.6, 0.0625, 0.6, (i + Math.floor(i / 4)) % 2 ? 0xfffaf0 : 0xe0566b)),
  box(0.5, 0.06, -0.4, 0.7, 0.4, 0.45, 0xb57a48), box(0.5, 0.45, -0.4, 0.75, 0.08, 0.5, 0x8a5f3e), cyl(-0.3, 0.06, 0.2, 0.45, 0.06, 0.45, 0xffffff), ball(-0.3, 0.1, 0.2, 0.25, 0.22, 0.25, 0xd8433f), cyl(-0.7, 0.06, -0.4, 0.18, 0.4, 0.18, 0x5fc2dc),
];
export const SUNFLOWERS: Model = [[-1.1, 0, 1.7], [-0.45, 0.2, 2.1], [0.2, -0.1, 1.8], [0.8, 0.15, 2.2], [1.3, -0.1, 1.6]].flatMap(([x, z, h]) => [
  box(x, 0, z, 0.125, h, 0.125, 0x4e8f4a), box(x + 0.15, h * 0.45, z, 0.35, 0.0625, 0.2, 0x5f9d4a), cyl(x, h - 0.35, z + 0.12, 0.7, 0.12, 0.7, 0xffc531, { turn: [Math.PI / 2, 0, 0] }), cyl(x, h - 0.33, z + 0.2, 0.36, 0.12, 0.36, 0x6b452d, { turn: [Math.PI / 2, 0, 0] }),
]);
export const PADDLING_POOL: Model = [
  cyl(0, 0, 0, 2.6, 0.4, 2.6, 0x4a8fbf), cyl(0, 0.2, 0, 2.6, 0.12, 2.6, 0xfffaf0), cyl(0, 0.3, 0, 2.2, 0.4, 2.2, 0, { cut: true }), cyl(0, 0, 0, 2.2, 0.3, 2.2, 0x7fd8ea),
  ball(0.4, 0.25, 0.3, 0.45, 0.4, 0.45, 0xffd84d), box(0.4, 0.45, 0.55, 0.15, 0.1, 0.15, 0xff8f2e),
];
export const PUMPKINS: Model = [[0, 0, 0.95], [0.8, 0.35, 0.65], [-0.65, 0.4, 0.55]].flatMap(([x, z, s]) => [
  ball(x, -0.05, z, s, s * 0.8, s, 0xe8782a), ball(x - s * 0.3, 0, z, s * 0.5, s * 0.7, s * 0.8, 0xd9661f), ball(x + s * 0.3, 0, z, s * 0.5, s * 0.7, s * 0.8, 0xd9661f), box(x, s * 0.7, z, 0.125, 0.22, 0.125, 0x5f7f3f),
]);
export const LEAF_PILE: Model = [
  round(0, -0.3, 0, 2.1, 0.95, 1.8, 0xd9772b), round(0.35, -0.2, 0.2, 1.3, 0.95, 1.2, 0xe8a33a), round(-0.4, -0.2, -0.15, 1.1, 0.8, 1.1, 0xb8472c),
  ...[[1.15, 0.3], [-1.1, 0.5], [0.4, 1.05], [-0.5, -1.05], [1, -0.7]].map(([x, z], i) => box(x, 0, z, 0.25, 0.0625, 0.25, AUTUMN[i])),
];
export const PENGUIN: Model = [
  round(0, 0.05, 0, 0.75, 1.05, 0.7, 0x2b3347), round(0, 0.1, 0.12, 0.55, 0.85, 0.6, 0xfffaf0), ball(0, 0.95, 0, 0.6, 0.55, 0.6, 0x2b3347), ball(0, 0.98, 0.12, 0.42, 0.36, 0.42, 0xfffaf0),
  box(0, 1.12, 0.35, 0.15, 0.1, 0.25, 0xf2a03d), ...pair(box(0.12, 1.25, 0.3, 0.0625, 0.0625, 0.0625, 0x2b3347), box(0.42, 0.35, 0, 0.1, 0.55, 0.3, 0x2b3347, { turn: [0, 0, 0.3] }), box(0.18, 0, 0.12, 0.22, 0.08, 0.4, 0xf2a03d)),
  cyl(0, 0.85, 0, 0.6, 0.15, 0.6, 0xd8433f),
];

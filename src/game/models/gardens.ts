import { ball, box, cone, cyl, mix, pair, prism, round, type Model } from '../core/model';

/** Ce que l'on trouve dans les espaces verts, là où aucune entreprise ne s'est encore installée. Au plus 11 m sur 8. */

const [STONE, SHADE, WATER, WOOD, GRAVEL] = [0xb9b3a6, 0x9a9da6, 0x5fc2dc, 0xa56b3c, 0xe3d5b4];

/** Petit lac bordé de pierres, ses nénuphars et son canard. On peut sauter dedans. */
export const LAKE: Model = [
  cyl(-0.75, -0.75, 0, 7.5, 1.25, 5.75, STONE), cyl(2, -0.75, 0.5, 5.25, 1.25, 4.75, SHADE), cyl(-2.5, -0.75, -0.5, 4.5, 1.25, 5, SHADE),
  ...[cyl(-0.75, 0.125, 0, 6.75, 0.5, 5, STONE, { cut: true }), cyl(2, 0.125, 0.5, 4.5, 0.5, 4, STONE, { cut: true }), cyl(-2.5, 0.125, -0.5, 3.75, 0.5, 4.25, STONE, { cut: true })],
  cyl(-0.75, -0.75, 0, 6.75, 0.875, 5, WATER), cyl(2, -0.75, 0.5, 4.5, 0.875, 4, WATER), cyl(-2.5, -0.75, -0.5, 3.75, 0.875, 4.25, mix(WATER, 0x2f7fa8, 0.25)),
  // Nénuphars en fleur
  ...[[-2.75, -0.75], [-1.75, 1.25], [2.5, 1.25], [0.5, -1.5]].flatMap(([x, z], i) => [cyl(x, 0.125, z, 0.9, 0.125, 0.8, 0x5dab5a), ...(i % 2 ? [] : [ball(x, 0.2, z, 0.35, 0.3, 0.35, 0xffb7cf)])]),
  // Une cane blanche
  round(1, 0.125, 0.25, 0.65, 0.45, 1, 0xffffff), round(1, 0.4, 0.75, 0.375, 0.6, 0.375, 0xffffff), box(1, 0.65, 1.05, 0.25, 0.125, 0.25, 0xff8f2e), ...[-1, 1].map((s) => box(1 + s * 0.19, 0.78, 0.85, 0.0625, 0.125, 0.125, 0x2b3347)),
];

/** Allée de gravier en croix, et une vasque au milieu. */
export const PATHS: Model = [
  box(0, -0.5, 0, 1.75, 0.57, 8.25, GRAVEL), box(0, -0.5, 0, 9.5, 0.57, 1.25, GRAVEL), cyl(0, -0.5, 0, 3.25, 0.57, 3.25, GRAVEL),
  cyl(0, 0, 0, 1, 0.25, 1, STONE), cyl(0, 0.25, 0, 0.5, 0.75, 0.5, STONE), cyl(0, 0.9, 0, 1.75, 0.35, 1.75, STONE, { taper: 1.2 }), cyl(0, 1.15, 0, 1.4, 0.125, 1.4, 0x7fd6ea),
];
/** Arche de roses, à l'entrée d'un jardin. */
export const ARCH: Model = [
  ...pair(box(1.125, 0, 0, 0.25, 2.5, 0.75, 0xf5efe2)), box(0, 2.5, 0, 2.75, 0.25, 0.75, 0xf5efe2),
  ...pair(round(1.125, 0.75, 0, 0.6, 1.9, 1, 0x5f9d43)), round(0, 2.4, 0, 2.9, 0.6, 1, 0x5f9d43),
  ...[[-1.25, 1.25], [1.25, 1.75], [-1, 2.5], [-0.25, 2.75], [0.6, 2.7], [1.1, 2.4], [-1.25, 2], [1.3, 1]].map(([x, y], i) => ball(x, y, 0.45, 0.35, 0.35, 0.35, i % 3 ? 0xf06a8a : 0xffc2d4)),
];
/** Carré planté, bordé de pierre. */
export const BED: Model = [box(0, -0.5, 0, 3, 0.75, 2.5, 0xcfc6b4), box(0, 0, 0, 2.5, 0.375, 2, 0x7a5236)];

/** Jardin de sable ratissé, sa lanterne et son petit pont rouge. */
export const ZEN: Model = [
  box(0, -0.5, 0, 9, 0.75, 6.5, 0x7a5236), box(0, -0.25, 0, 8.5, 0.5, 6, 0xf3ead2), box(0, 0.125, 0, 8.5, 0.25, 6, 0, { cut: true }), box(0, -0.25, 0, 8.5, 0.375, 6, 0xf3ead2),
  // Les vagues du râteau
  ...[-2.5, -1.75, -1, 1, 1.75, 2.5].map((z) => box(0, 0, z, 8.5, 0.125, 0.25, 0xdccfae)), ...[3.5, 2.5].flatMap((r, i) => [cyl(-2.25, 0, 0, r, 0.125, r, i ? 0xf3ead2 : 0xdccfae)]),
  ball(-2.25, -0.25, 0, 1.75, 1.5, 1.5, SHADE), ball(-3, -0.25, 0.6, 0.9, 0.9, 0.9, 0x868a95), round(-1.6, 0, 0.75, 0.75, 0.375, 0.6, 0x7ab552),
  // Le pont, bombé
  ...[-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((x) => box(2.25 + x, 0.125 + 0.4 * (1 - (x / 1.5) ** 2), 1.5, 0.5, 0.25, 1.25, 0xc8463c)), ...[-0.6, 0.6].map((z) => box(2.25, 0.95, 1.5 + z, 2.5, 0.125, 0.125, 0xd9544a)), ...[-1.1, 0, 1.1].flatMap((x) => [-0.6, 0.6].map((z) => box(2.25 + x, 0.3, 1.5 + z, 0.125, 0.75, 0.125, 0xd9544a))),
  // La lanterne de pierre
  box(3, 0.125, -1.75, 0.75, 0.25, 0.75, SHADE), box(3, 0.375, -1.75, 0.25, 0.75, 0.25, SHADE), box(3, 1.125, -1.75, 0.75, 0.5, 0.75, SHADE), box(3, 1.2, -1.75, 0.375, 0.3, 0.8, 0xffe0a3, { glow: 'window' }), cone(3, 1.625, -1.75, 1.25, 0.5, 1.25, 0x868a95),
];

/** Bac à sable, son seau et son château. */
export const SANDBOX: Model = [
  box(0, -0.25, 0, 3, 0.5, 3, WOOD), box(0, 0.125, 0, 2.5, 0.25, 2.5, 0, { cut: true }), box(0, -0.25, 0, 2.5, 0.375, 2.5, 0xf0dca6),
  box(-0.4, 0.125, -0.3, 0.875, 0.375, 0.875, 0xe4cb8d), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => cyl(-0.4 + x * 0.4, 0.125, -0.3 + z * 0.4, 0.3, 0.625, 0.3, 0xe4cb8d))), cyl(0.75, 0.125, 0.6, 0.4, 0.375, 0.4, 0xd8433f, { taper: 1.2 }),
];
/** Toboggan : l'échelle derrière, la glissière vers +z. */
export const SLIDE: Model = [
  ...pair(box(0.5, 0, -1.5, 0.125, 2.75, 0.125, 0x2f9e8f), box(0.5, 0, -0.75, 0.125, 2.75, 0.125, 0x2f9e8f)), ...[0.4, 0.8, 1.2].map((y) => box(0, y, -1.55, 0.9, 0.125, 0.125, 0xfffaf0)),
  box(0, 1.6, -1.125, 1.1, 0.125, 0.9, 0xf2b632), prism(0, 2.75, -1.125, 1.1, 0.6, 1.4, 0xd8433f, { turn: [0, Math.PI / 2, 0] }),
  ...Array.from({ length: 11 }, (_, i) => box(0, 1.5 - i * 0.14, -0.6 + i * 0.22, 0.875, 0.2, 0.25, 0xffc531)), ...pair(...Array.from({ length: 11 }, (_, i) => box(0.45, 1.55 - i * 0.14, -0.6 + i * 0.22, 0.125, 0.35, 0.25, 0xf2842b))),
];

/** Kiosque à musique, ouvert de tous les côtés. */
export const BANDSTAND: Model = [
  cyl(0, -0.5, 0, 5, 0.75, 5, 0xcfc6b4), cyl(0, 0.125, 0, 4.5, 0.25, 4.5, 0xc79a63),
  ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    return [box(Math.sin(a) * 2.1, 0.25, Math.cos(a) * 2.1, 0.25, 2.75, 0.25, 0xffffff), box(Math.sin(a) * 2.1, 2.6, Math.cos(a) * 2.1, 0.5, 0.375, 0.5, 0xffffff)];
  }),
  cyl(0, 3, 0, 5, 0.25, 5, 0xffffff), cone(0, 3.25, 0, 5.25, 1.75, 5.25, 0x2f9e8f), cyl(0, 4.75, 0, 0.375, 0.5, 0.375, 0xf2c14e),
];

/** Pommier : un arbre rond, ses fruits rouges bien visibles. */
export const APPLE_TREE: Model = [
  cyl(0, 0, 0, 0.45, 1.6, 0.45, 0x7a5236), ball(0, 1.2, 0, 2.6, 2.25, 2.6, 0x5f9d43), ball(0.4, 2.1, 0.2, 1.6, 1.4, 1.6, 0x78b552),
  ...[[1.1, 1.75, 0.5], [-0.9, 1.6, 0.9], [0.2, 2.1, 1.2], [-1.1, 2.3, -0.4], [0.9, 2.4, -0.8], [-0.2, 1.6, -1.2], [0.5, 2.9, 0.7]].map(([x, y, z]) => ball(x, y, z, 0.3, 0.3, 0.3, 0xd8433f)),
];
/** Épouvantail, un merle sur le bras. */
export const SCARECROW: Model = [
  box(0, 0, 0, 0.125, 2, 0.125, 0x7a5236), box(0, 1.25, 0, 1.75, 0.25, 0.25, 0x4a8fbf), box(0, 0.75, 0, 0.75, 0.75, 0.375, 0x4a8fbf), ...pair(box(0.95, 1.2, 0, 0.25, 0.25, 0.25, 0xe8c25a)),
  round(0, 1.5, 0, 0.6, 0.6, 0.5, 0xf3d9a8), cyl(0, 2, 0, 1.125, 0.125, 1.125, 0xc79a63), cyl(0, 2.1, 0, 0.6, 0.375, 0.6, 0xc79a63), ...pair(box(0.14, 1.8, 0.26, 0.1, 0.125, 0.1, 0x2b3347)),
  round(0.75, 1.5, 0, 0.25, 0.25, 0.4, 0x2b3347), box(0.75, 1.62, 0.25, 0.0625, 0.0625, 0.125, 0xf2a03d),
];
/** Champignons au pied des arbres. */
export const MUSHROOMS: Model = [[0, 0, 0.55, 0xd8433f], [0.45, 0.2, 0.4, 0xd8433f], [-0.3, 0.35, 0.35, 0xc79a63]].flatMap(([x, z, s, color]) => [cyl(x, 0, z, s * 0.4, s * 0.7, s * 0.4, 0xf7ead0), ball(x, s * 0.45, z, s, s * 0.6, s, color), ball(x + s * 0.2, s * 0.8, z + s * 0.2, s * 0.22, s * 0.2, s * 0.22, 0xffffff)]);

/** Saule pleureur, au bord des lacs. */
export const WILLOW: Model = [
  cyl(0, 0, 0, 0.75, 2.75, 0.75, 0x7a5a40, { taper: 0.7 }), ball(0, 2.25, 0, 3.75, 2.25, 3.75, 0x7fb552), ball(0.4, 3.25, 0.2, 2.5, 1.5, 2.5, 0x9acb66),
  ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const long = 1.75 + (i % 3) * 0.45; return box(Math.cos(a) * 1.8, 3.1 - long, Math.sin(a) * 1.8, 0.4, long, 0.4, i % 2 ? 0x8fc25c : 0x74a94a); }),
];
/** Ponton de bois, long de 7, vers +z. */
export const JETTY: Model = [
  ...Array.from({ length: 14 }, (_, i) => box(0, 0.05, -3.25 + i * 0.5, 2, 0.2, 0.45, i % 2 ? 0xb5835a : 0xa87750)), ...pair(...[-1, 1.25, 3.1].map((z) => cyl(0.95, -2.5, z, 0.3, 3.4, 0.3, 0x7a5236))), box(0.6, 0.25, 2.9, 0.125, 1.5, 0.125, 0x37414f), box(0.6, 1.75, 2.9, 0.38, 0.38, 0.38, 0xffe3a0, { glow: 'light' }),
];
/** Barque et ses rames, étrave vers +z. */
export const ROWBOAT: Model = [
  round(0, -0.4, 0, 1.5, 0.9, 3.4, 0xd8433f), round(0, 0, 0, 1.1, 0.75, 2.9, 0, { cut: true }), round(0, -0.3, 0, 1.1, 0.4, 2.9, 0xc79a63), ...[-0.7, 0.6].map((z) => box(0, 0.2, z, 1.25, 0.125, 0.4, 0xe3c08d)), ...pair(box(0.95, 0.35, 0.1, 1.5, 0.1, 0.1, 0xc79a63, { turn: [0, 0.35, -0.2] })),
];
/** Cygne, et une famille de canards : ils flottent. */
export const SWAN: Model = [round(0, 0, 0, 0.9, 0.6, 1.4, 0xffffff), cone(0, 0.35, -0.75, 0.5, 0.5, 0.4, 0xf1f3f6, { turn: [-0.5, 0, 0] }), box(0, 0.4, 0.65, 0.27, 1, 0.27, 0xffffff), round(0, 1.25, 0.75, 0.38, 0.35, 0.5, 0xffffff), box(0, 1.3, 1.06, 0.2, 0.14, 0.25, 0xff8f2e), box(0, 1.42, 0.98, 0.27, 0.1, 0.1, 0x2b3347), ...pair(round(0.42, 0.15, -0.05, 0.2, 0.5, 1.05, 0xf1f3f6))];
export const DUCKS: Model = [[0, 0, 0.9, 0x8a5f3e], [-0.35, -1, 0.5, 0xffd84d], [0.3, -1.25, 0.5, 0xffd84d], [-0.05, -1.7, 0.5, 0xffd84d]].flatMap(([x, z, s, color], i) => [round(x, 0, z, 0.5 * s, 0.42 * s, 0.85 * s, color), ball(x, 0.3 * s, z + 0.35 * s, 0.4 * s, 0.42 * s, 0.4 * s, i ? 0xffe066 : 0x2f7f5a), box(x, 0.42 * s, z + 0.6 * s, 0.19, 0.0625, 0.19, 0xff8f2e)]);

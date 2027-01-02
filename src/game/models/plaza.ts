import { ball, box, cone, cyl, hash, mix, pair, place, round, type Model, type Prim } from '../core/model';

/** Le cœur de la ville : la grande fontaine, ses massifs et tout ce qui les entoure. */

const [STONE, PALE, SHADOW, WATER, SHEET] = [0xe2dac8, 0xf3ecdc, 0xb9ae98, 0x5fc2dc, 0x8fdcef];
/** Du buis et du lierre : ils restent verts en toute saison. */
const [HEDGE, LEAF, PALE_LEAF] = [0x4e8f4a, 0x6eac4a, 0x8bc45f];
const [SOIL, IRON] = [0x7a5236, 0x37414f];

/** Bassins de la fontaine : rayon, puis hauteur de l'eau. Les jets partent et retombent là. */
export const POOLS = [{ radius: 3.5, water: 0.6 }, { radius: 2, water: 1.95 }, { radius: 1.05, water: 3.1 }] as const;

export const GRAND_FOUNTAIN: Model = [
  cyl(0, 0, 0, 8.5, 0.25, 8.5, SHADOW), cyl(0, 0, 0, 8, 0.75, 8, STONE), cyl(0, 0.625, 0, 8.25, 0.25, 8.25, PALE), cyl(0, 0.375, 0, 7, 0.625, 7, 0, { cut: true }), cyl(0, 0.25, 0, 7, 0.375, 7, WATER),
  ...Array.from({ length: 8 }, (_, i): Prim[] => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const [x, z] = [Math.sin(a) * 3.75, Math.cos(a) * 3.75];
    return [box(x, 0.75, z, 0.625, 0.375, 0.625, PALE), ball(x, 1.05, z, 0.5, 0.5, 0.5, i % 2 ? 0xf2c14e : 0x2f9e8f)];
  }).flat(),
  // Le pied, puis la vasque du milieu
  cyl(0, 0.5, 0, 2, 0.5, 2, SHADOW), cyl(0, 0.75, 0, 1.25, 1, 1.25, STONE), cyl(0, 1.25, 0, 3.5, 0.5, 3.5, STONE, { taper: 1.25 }), cyl(0, 1.75, 0, 4.5, 0.375, 4.5, PALE), cyl(0, 1.875, 0, 3.875, 0.375, 3.875, 0, { cut: true }), cyl(0, 1.75, 0, 3.875, 0.25, 3.875, WATER),
  // La vasque du haut
  cyl(0, 1.75, 0, 0.875, 1.125, 0.875, STONE), cyl(0, 2.625, 0, 1.75, 0.375, 1.75, STONE, { taper: 1.3 }), cyl(0, 2.875, 0, 2.5, 0.375, 2.5, PALE), cyl(0, 3, 0, 2, 0.375, 2, 0, { cut: true }), cyl(0, 2.875, 0, 2, 0.25, 2, SHEET),
  // Un raton laveur de pierre, sa mandarine entre les pattes
  cyl(0, 3, 0, 1, 0.375, 1, STONE), round(0, 3.35, 0, 0.9, 0.95, 0.8, 0xa9adb5), round(0, 4.15, 0.06, 0.95, 0.7, 0.75, 0xb7bbc3), ...pair(box(0.22, 4.4, 0.4, 0.26, 0.2, 0.16, 0x6f7480), cone(0.32, 4.75, 0, 0.26, 0.3, 0.2, 0x8a8f9a)),
  box(0, 4.25, 0.46, 0.26, 0.16, 0.16, 0xe7e1d3), ball(0, 3.65, 0.5, 0.36, 0.34, 0.36, 0xff8f2e), round(0.3, 3.4, -0.5, 0.34, 0.34, 0.5, 0x8a8f9a), round(0.38, 3.45, -0.8, 0.3, 0.3, 0.26, 0x6f7480),
];

/** Massifs en arc de cercle : rayons, demi-ouverture, et rayon où se trouve leur milieu. */
export const ARC = { inner: 9.5, outer: 13.75, half: 0.38, middle: 11.6 } as const;
/** Vrai si ce point, compté depuis le milieu du massif, y est planté ; `margin` : retrait depuis le bord. */
export function inArc(x: number, z: number, margin = 0): boolean {
  const radius = Math.hypot(x, z + ARC.middle);
  const side = (ARC.half - Math.abs(Math.atan2(x, z + ARC.middle))) * radius;
  return radius > ARC.inner + margin && radius < ARC.outer - margin && side > margin;
}
const CUBE = 0.25;
/** Massif bordé de pierre et d'une petite haie. Son centre de courbure est vers -z. */
export const ARC_BED: Model = Array.from({ length: 24 }, (_, j) => (j - 12 + 0.5) * CUBE).flatMap((z) => {
  const prims: Prim[] = [];
  const kindAt = (x: number) => (!inArc(x, z) ? 0 : !inArc(x, z, 0.375) ? 1 : !inArc(x, z, 0.75) ? 2 : 3);
  for (let i = -26; i < 26;) {
    const kind = kindAt((i + 0.5) * CUBE);
    let end = i + 1;
    while (end < 26 && kindAt((end + 0.5) * CUBE) === kind) end++;
    if (kind > 0) prims.push(box(((i + end) / 2) * CUBE, 0, z, (end - i) * CUBE, [0, 0.5, 0.75, 0.5][kind], CUBE, [0, PALE, HEDGE, SOIL][kind]));
    i = end;
  }
  return prims;
});

const bush = (...prims: Prim[]): Model => prims;
/** Buis taillés, un par massif : le renard, le caneton, le lapin et le chat. Ils regardent vers -z, la fontaine. */
export const TOPIARIES: readonly Model[] = [
  bush(round(0, 0, 0.2, 1.1, 1.25, 1.3, HEDGE), round(0, 1.1, -0.15, 1.25, 0.95, 1, LEAF), ...pair(cone(0.38, 1.9, -0.1, 0.44, 0.75, 0.38, HEDGE)), round(0, 1.2, -0.75, 0.5, 0.4, 0.5, PALE_LEAF), round(0, 0.15, 1.1, 0.6, 0.6, 0.9, LEAF), round(0, 0.5, 1.6, 0.5, 0.8, 0.5, PALE_LEAF), ...pair(ball(0.3, 1.55, -0.65, 0.19, 0.19, 0.19, 0xffffff)), ball(0, 1.45, -1, 0.19, 0.19, 0.19, 0xd8433f)),
  bush(round(0, 0, 0.25, 1.25, 1.1, 1.7, LEAF), round(0, 0.85, -0.35, 0.95, 1, 0.95, HEDGE), box(0, 1.2, -0.95, 0.5, 0.25, 0.44, 0xf2a03d), cone(0, 0.75, 1.1, 0.6, 0.6, 0.5, HEDGE, { turn: [0.5, 0, 0] }), ...pair(round(0.65, 0.35, 0.3, 0.3, 0.5, 1, HEDGE), ball(0.28, 1.5, -0.75, 0.19, 0.19, 0.19, 0xffffff))),
  bush(round(0, 0, 0.2, 1.1, 1.2, 1.25, LEAF), round(0, 1.05, -0.15, 1, 0.9, 0.95, HEDGE), ...pair(round(0.25, 1.8, -0.05, 0.3, 1.1, 0.3, HEDGE), box(0.25, 1.95, -0.19, 0.13, 0.75, 0.13, 0xf5a9c9)), ball(0, 0.25, 0.95, 0.56, 0.56, 0.56, 0xfffaf0), ...pair(ball(0.25, 1.5, -0.6, 0.19, 0.19, 0.19, 0xffffff)), ball(0, 1.3, -0.65, 0.19, 0.19, 0.19, 0xf06a8a)),
  bush(round(0, 0, 0.2, 1.1, 1.3, 1.2, HEDGE), round(0, 1.15, -0.1, 1.15, 0.9, 0.95, LEAF), ...pair(cone(0.36, 1.9, -0.05, 0.4, 0.5, 0.35, HEDGE)), ...[0, 1, 2, 3, 4].map((i) => box(0.6 + i * 0.1, 0.3 + i * 0.28, 0.75, 0.25, 0.4, 0.25, i > 3 ? PALE_LEAF : HEDGE)), ...pair(ball(0.27, 1.6, -0.58, 0.19, 0.19, 0.19, 0xffffff)), ball(0, 1.42, -0.62, 0.19, 0.19, 0.19, 0xf5a9c9)),
];

export const FLOWER_GATE: Model = [
  ...pair(box(4.25, 0, 0, 1.25, 0.75, 1.25, PALE), box(4.25, 0.75, 0, 0.5, 3.25, 0.5, 0xfffaf0), round(4.25, 0.75, 0, 1.1, 1.1, 1.1, HEDGE), round(4.25, 1.75, 0, 0.9, 1.6, 0.9, LEAF)),
  ...Array.from({ length: 19 }, (_, i): Prim[] => {
    const t = i / 9 - 1;
    const [x, y] = [t * 4.25, 3.75 + 1.4 * (1 - t * t)];
    return [box(x, y, 0, 0.625, 0.375, 0.5, 0xfffaf0), round(x, y + 0.15, 0, 0.8, 0.7 + hash(i) * 0.3, 1, i % 2 ? HEDGE : LEAF), ...[-0.5, 0.5].map((z, k) => ball(x + (hash(i, k) - 0.5) * 0.3, y + 0.1 + hash(k, i) * 0.6, z, 0.4, 0.4, 0.3, [0xf06a8a, 0xffc2d4, 0xffffff, 0xc7a0f0][(i + k) % 4]))];
  }).flat(),
  // Quelques grappes de glycine pendent sous l'arc
  ...[-2.9, -1.6, 0, 1.6, 2.9].flatMap((x, i) => { const y = 3.75 + 1.4 * (1 - (x / 4.25) ** 2); return [ball(x, y - 0.5, 0, 0.45, 0.6, 0.45, 0xb28dff), ball(x, y - 0.85 - (i % 2) * 0.15, 0, 0.3, 0.45, 0.3, 0xc7a0f0)]; }),
];

export const TREE_BENCH: Model = [
  cyl(0, 0, 0, 2.25, 0.625, 2.25, PALE), cyl(0, 0.375, 0, 1.75, 0.375, 1.75, 0, { cut: true }), cyl(0, 0, 0, 1.75, 0.5, 1.75, SOIL),
  ...Array.from({ length: 8 }, (_, i) => box(Math.sin((i * Math.PI) / 4) * 1.55, 0, Math.cos((i * Math.PI) / 4) * 1.55, 0.19, 0.375, 0.19, IRON)), cyl(0, 0.375, 0, 3.75, 0.125, 3.75, 0xb57a48), cyl(0, 0.375, 0, 2.5, 0.125, 2.5, 0, { cut: true }), cyl(0, 0, 0, 2.25, 0.625, 2.25, PALE), cyl(0, 0.5, 0, 1.75, 0.25, 1.75, SOIL),
  ...[0.4, 1.9, 3.3, 4.9].map((a, i) => ball(Math.sin(a) * 0.6, 0.65, Math.cos(a) * 0.6, 0.38, 0.32, 0.38, [0xffd166, 0xff8fab, 0xffffff, 0xc7a0f0][i])),
];

/** Haie basse fleurie, longue de 5,5, entre la place et la rue. */
export const LOW_HEDGE: Model = [
  box(0, 0, 0, 5.5, 0.375, 1, PALE), box(0, 0.25, 0, 5.25, 0.625, 0.75, HEDGE), ...Array.from({ length: 10 }, (_, i) => ball(-2.35 + i * 0.52, 0.78, (hash(i, 3) - 0.5) * 0.4, 0.35, 0.28, 0.35, [0xff8fab, 0xffffff, 0xffd166][i % 3])),
];

/** Guirlande de lampions entre deux lampadaires, le long de x. */
export const festoon = (length: number): Model => {
  const count = Math.round(length / 0.25);
  const heightAt = (t: number) => -1.1 * (1 - (t * 2 - 1) ** 2);
  return Array.from({ length: count }, (_, i): Prim[] => {
    const t = (i + 0.5) / count;
    const [x, y] = [(t - 0.5) * length, heightAt(t)];
    return [box(x, y, 0, 0.25, 0.0625, 0.0625, IRON), ...(i % 5 === 2 ? [ball(x, y - 0.3, 0, 0.27, 0.32, 0.27, [0xffd27a, 0xff9a3d, 0xffe9b8, 0xff8fab][Math.floor(i / 5) % 4], { glow: 'light' })] : [])];
  }).flat();
};

/** Charrette de la fleuriste, ouverte vers +z. */
export const FLOWER_CART: Model = [
  box(0, 0.75, 0, 3, 0.25, 1.5, 0x2f9e8f), box(0, 1, -0.65, 3, 0.75, 0.19, 0x26857a), ...pair(box(1.4, 0, -0.55, 0.15, 3, 0.15, 0xfffaf0), box(1.4, 0, 0.6, 0.15, 0.75, 0.15, 0xfffaf0)),
  ...[-3, -2, -1, 0, 1, 2, 3].map((i) => box(i * 0.5, 2.9, 0.1, 0.5, 0.15, 2, i % 2 ? 0xf06a8a : 0xfffaf0, { turn: [0.16, 0, 0] })),
  ...pair(...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return box(1.62, 0.5 + Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.125, 0.19, 0.19, 0x7a4b2c); }), box(1.62, 0.5, 0, 0.125, 0.19, 0.19, 0xf2c14e)),
  ...[-1.1, -0.37, 0.37, 1.1].flatMap((x, i) => [-0.25, 0.4].flatMap((z, k) => [cyl(x, 1, z, 0.5, 0.4, 0.5, 0xb9a48a, { taper: 1.2 }), ...[-0.13, 0.13].flatMap((dx) => [-0.13, 0.13].map((dz) => ball(x + dx, 1.4 + hash(i, k, dx) * 0.2, z + dz, 0.27, 0.27, 0.27, [0xf06a8a, 0xffd166, 0xffffff, 0x8fb4f5, 0xc7a0f0, 0xff8f2e][(i + k * 2) % 6])))])),
  ...pair(cyl(2.15, 0, 0.6, 0.6, 0.5, 0.6, 0xc08a50), round(2.15, 0.45, 0.6, 0.7, 0.6, 0.7, 0x78b552)),
];

/** Parterre à la française, 11 sur 8 : haies basses, quatre carrés de fleurs et une vasque. */
export const PARTERRE: Model = [
  // Sur la grille des cubes, un cran au-dessus de l'herbe : à la même hauteur, les deux clignoteraient.
  box(0, -0.5, 0, 11, 0.625, 8, 0xe3d5b4),
  ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz): Prim[] => {
    const [x, z] = [sx * 3.1, sz * 2.25];
    const color = sx * sz > 0 ? 0xf06a8a : 0xffd166;
    return [
      box(x, 0, z, 4, 0.625, 2.75, HEDGE), box(x, 0.25, z, 3.25, 0.5, 2, 0, { cut: true }), box(x, 0, z, 3.25, 0.375, 2, SOIL),
      ...Array.from({ length: 15 }, (_, i) => ball(x - 1.3 + (i % 5) * 0.65, 0.33, z - 0.65 + Math.floor(i / 5) * 0.65, 0.42, 0.34, 0.42, (i + Math.floor(i / 5)) % 3 === 0 ? 0xffffff : color)),
      ball(x + sx * 1.8, 0.4, z + sz * 1.15, 0.9, 0.9, 0.9, LEAF),
    ];
  })),
  cyl(0, 0, 0, 1.5, 0.375, 1.5, STONE), cyl(0, 0.375, 0, 0.625, 0.75, 0.625, PALE), cyl(0, 1, 0, 1.75, 0.5, 1.75, STONE, { taper: 1.3 }), round(0, 1.4, 0, 1.5, 0.6, 1.5, LEAF), ...[0, 1, 2, 3, 4].map((i) => ball(Math.sin(i * 1.26) * 0.5, 1.85, Math.cos(i * 1.26) * 0.5, 0.4, 0.4, 0.4, i % 2 ? 0xffffff : 0xc7a0f0)),
];

/** Plate-bande le long de la mairie, 3,5 sur 9 : la rue d'à côté ne laisse pas plus de place. */
export const SIDE_BED: Model = [
  box(0, -0.5, 0, 3.5, 0.625, 9, 0xe3d5b4),
  ...[-1, 1].flatMap((s): Prim[] => [
    box(0, 0, s * 2.75, 3, 0.625, 2.75, HEDGE), box(0, 0.25, s * 2.75, 2.25, 0.5, 2, 0, { cut: true }), box(0, 0, s * 2.75, 2.25, 0.375, 2, SOIL),
    ...Array.from({ length: 9 }, (_, i) => ball(-0.65 + (i % 3) * 0.65, 0.33, s * 2.75 - 0.6 + Math.floor(i / 3) * 0.6, 0.42, 0.34, 0.42, i % 2 ? 0xffffff : s > 0 ? 0xf06a8a : 0xffd166)),
  ]),
  cyl(0, 0, 0, 1.25, 0.375, 1.25, STONE), ball(0, 0.25, 0, 1.25, 1.5, 1.25, LEAF), ball(0, 1.5, 0, 0.75, 0.75, 0.75, HEDGE),
];

export const TUB: Model = [box(0, 0, 0, 1, 0.75, 1, 0x2f7f78), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * 0.45, 0, z * 0.45, 0.19, 0.875, 0.19, 0xfffaf0))), box(0, 0.7, 0, 0.8, 0.1, 0.8, SOIL), cyl(0, 0.75, 0, 0.19, 0.9, 0.19, SOIL), ball(0, 1.35, 0, 1.25, 1.25, 1.25, HEDGE), ...[0, 1, 2, 3, 4].map((i) => ball(Math.sin(i * 1.3) * 0.5, 1.6 + (i % 3) * 0.25, Math.cos(i * 1.3) * 0.5, 0.25, 0.25, 0.25, 0xffffff))];

/** Pigeon de la place, au sol puis ailes ouvertes. */
export const [PIGEON, PIGEON_FLYING]: readonly Model[] = [false, true].map((flying) => [
  round(0, 0.13, 0, 0.27, 0.27, 0.45, 0x8d9bb5), box(0, 0.2, -0.3, 0.19, 0.0625, 0.25, 0x5d6a85), ball(0, 0.33, 0.2, 0.2, 0.24, 0.2, 0x6f7da0), ball(0, 0.3, 0.17, 0.21, 0.1, 0.19, 0x3fa77c), box(0, 0.4, 0.33, 0.0625, 0.0625, 0.13, 0xf2a65a),
  ...(flying ? pair(box(0.38, 0.3, 0, 0.56, 0.0625, 0.31, mix(0x8d9bb5, 0xffffff, 0.3)), box(0.62, 0.3, -0.03, 0.13, 0.07, 0.25, 0x4d5870)) : pair(box(0.06, 0, 0.02, 0.0625, 0.13, 0.0625, 0xf5a12d), round(0.13, 0.17, -0.03, 0.07, 0.19, 0.38, 0x7785a3))),
]);

export const TERRACE: Model = [
  cyl(0, 0, 0, 0.1, 2.75, 0.1, 0xf0ead8), cone(0, 2.2, 0, 3, 0.8, 3, 0x2f7f78), cone(0, 2.55, 0, 1.6, 0.45, 1.6, 0xfffaf0), cyl(0, 0.75, 0, 1.25, 0.1, 1.25, 0xfdf6e3), cyl(0.25, 0.85, 0.2, 0.2, 0.19, 0.2, 0xffffff), cyl(-0.3, 0.85, -0.1, 0.32, 0.0625, 0.32, 0xffffff), ball(-0.3, 0.88, -0.1, 0.22, 0.14, 0.22, 0xc79a63),
  ...[0, Math.PI].flatMap((a) => place([box(0, 0.42, 1, 0.5, 0.0625, 0.5, 0xb57a48), box(0, 0.45, 1.24, 0.5, 0.55, 0.0625, 0xb57a48), ...pair(box(0.2, 0, 0.8, 0.0625, 0.42, 0.0625, IRON), box(0.2, 0, 1.2, 0.0625, 0.42, 0.0625, IRON))], 0, 0, 0, a + 0.4)),
];

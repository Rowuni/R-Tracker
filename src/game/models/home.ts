import { ball, box, cone, cyl, pair, prism, round, type Model, type Prim } from '../core/model';

/** Le jardin du renard : son garage, sa terrasse, et de quoi y passer l'après-midi. */

const [WOOD, PLANK, WHITE, ROOF, WALL, IRON] = [0xa56b3c, 0xc79a63, 0xfffaf0, 0xe8722a, 0xfbeed3, 0x37414f];

/** Garage ouvert, porte vers +z : on voit ce qui y dort. Larg. 6,5 ; prof. 7. */
export const GARAGE = { width: 6.5, depth: 7 } as const;
export const GARAGE_MODEL: Model = [
  box(0, 0, 0, 6.75, 0.125, 7.25, 0xb8a68e), box(0, 0, -3.25, 6.5, 3.25, 0.5, WALL), ...pair(box(3, 0, 0, 0.5, 3.25, 7, WALL), box(2.625, 0, 3.25, 0.5, 2.75, 0.5, WHITE)),
  box(0, 2.75, 3.25, 6.5, 0.75, 0.5, WHITE), box(0, 2.5, 3.1, 4.75, 0.25, 0.25, 0x3f8f8a), box(0, 2.65, 2.4, 4.75, 0.125, 1.25, 0x3f8f8a),
  box(0, 3.25, 0, 6.5, 0.25, 7, WHITE), prism(0, 3.5, 0, 7.75, 2, 8, ROOF), prism(0, 3.5, 0, 6.6, 1.5, 6.75, WALL),
  // Une lampe au-dessus de la porte, un établi et des outils au fond
  box(0, 3.55, 3.55, 0.5, 0.5, 0.5, 0xffe3a0, { glow: 'light' }), box(0, 0.75, -2.65, 4.5, 0.19, 0.75, WOOD), ...pair(box(2, 0, -2.65, 0.25, 0.75, 0.5, WOOD)),
  ...[[-1.6, 0xd8433f], [-0.8, 0xf2b632], [0.1, 0x4a8fbf], [1, 0x2f9e8f]].map(([x, color]) => box(x, 1.6, -2.95, 0.25, 0.75, 0.125, color)), box(1.6, 0.94, -2.6, 0.75, 0.44, 0.5, 0xd8433f), cyl(-1.9, 0.94, -2.6, 0.44, 0.44, 0.44, 0xe9ecef),
  // Pneus empilés dans un coin
  ...[0, 0.25, 0.5].map((y) => cyl(2.2, y + 0.125, -1.6, 0.75, 0.25, 0.75, 0x23202a)),
];
/** Allée du garage à la rue, puis dalles du jardin. */
export const DRIVEWAY: Model = [box(0, -0.4, 0, 5.25, 0.48, 2, 0xcfc8ba), ...pair(box(1.1, -0.4, 0, 0.75, 0.5, 2, 0xb9b3a6))];
export const FLAGSTONE: Model = [round(0, -0.3, 0, 1.25, 0.38, 0.9, 0xcfc8ba)];

/** Clôture blanche, longue de 2 ; des lattes pointues. */
export const PICKET: Model = [
  box(0, 0.3, -0.06, 2, 0.125, 0.07, WHITE), box(0, 0.72, -0.06, 2, 0.125, 0.07, WHITE), ...[-0.84, -0.5, -0.17, 0.17, 0.5, 0.84].flatMap((x) => [box(x, 0, 0, 0.19, 0.94, 0.07, WHITE), box(x, 0.94, 0, 0.07, 0.125, 0.07, WHITE)]),
];
/** Portillon ouvert entre deux poteaux, une lanterne sur chacun. */
export const GATE: Model = [...pair(box(0.95, 0, 0, 0.3, 1.4, 0.3, WHITE), box(0.95, 1.4, 0, 0.25, 0.3, 0.25, 0xffe3a0, { glow: 'light' }), box(0.95, 1.7, 0, 0.38, 0.125, 0.38, IRON)), ...[0.1, 0.35, 0.6, 0.85].map((z) => box(-0.85, 0.1, -z - 0.1, 0.07, 0.95, 0.15, 0x3f8f8a)), box(-0.85, 0.6, -0.55, 0.07, 0.125, 0.9, 0x2f7f78)];
/** Haie taillée derrière la clôture, longue de 2. */
export const HEDGE: Model = [box(0, 0, 0, 2, 1.15, 0.75, 0x4e8f4a), box(0, 1.1, 0, 1.75, 0.125, 0.5, 0x6fae4a), ...[-0.6, 0.1, 0.7].map((x, i) => ball(x, 0.5 + (i % 2) * 0.35, 0.34, 0.3, 0.3, 0.2, i % 2 ? 0xffffff : 0xffc2d4))];

/** Terrasse de bois, sa table dressée, quatre chaises et un parasol. */
export const DECK: Model = [
  ...Array.from({ length: 11 }, (_, i) => box(0, -0.25, -2.5 + i * 0.5, 8, 0.5, 0.45, i % 2 ? PLANK : 0xb98a5e)),
  box(-1.4, 0.95, 0, 2.25, 0.125, 1.25, WHITE), ...pair(box(0.9, 0.25, 0.45, 0.125, 0.75, 0.125, WHITE), box(0.9, 0.25, -0.45, 0.125, 0.75, 0.125, WHITE)).map((p): Prim => ({ ...p, at: [p.at[0] - 1.4, p.at[1], p.at[2]] })),
  cyl(-1.4, 1.05, 0, 0.1, 2.3, 0.1, 0xf0ead8), cone(-1.4, 2.7, 0, 3.4, 0.9, 3.4, 0x3f8f8a), cone(-1.4, 3.1, 0, 1.8, 0.5, 1.8, WHITE), cyl(-2, 1.07, 0.2, 0.38, 0.0625, 0.38, 0xffffff), ball(-2, 1.1, 0.2, 0.25, 0.2, 0.25, 0xd8433f), cyl(-0.85, 1.07, -0.2, 0.25, 0.38, 0.25, 0x9fdcf0),
  ...[[-2, 1.05, 1], [-0.8, 1.05, 1], [-2, -1.05, -1], [-0.8, -1.05, -1]].flatMap(([x, z, s]) => [box(x, 0.65, z, 0.56, 0.1, 0.5, PLANK), box(x, 0.7, z + s * 0.24, 0.56, 0.6, 0.07, PLANK), box(x, 0.25, z, 0.4, 0.4, 0.38, 0x7a5236)]),
  // Deux poteaux portent les lampions
  ...pair(box(3.9, 0.25, -2.55, 0.19, 3.2, 0.19, WHITE)),
  // Barbecue, et un coin canapé
  cyl(2.9, 0.25, -1.9, 0.44, 0.75, 0.44, IRON), ball(2.9, 0.85, -1.9, 1, 0.75, 1, 0xd8433f), box(2.9, 1.5, -1.9, 0.25, 0.19, 0.125, IRON),
  box(2.4, 0.25, 1.6, 2.5, 0.5, 1, 0xb98a5e), box(2.4, 0.7, 1.6, 2.4, 0.25, 0.9, 0xf5efe2), box(2.4, 0.75, 2.05, 2.5, 0.7, 0.25, 0xb98a5e), box(1.8, 0.95, 1.75, 0.6, 0.5, 0.25, 0xe8722a), box(3, 0.95, 1.75, 0.6, 0.5, 0.25, 0x3f8f8a),
];

/** Bassin de baignade bordé de bois, une échelle et une bouée canard. On peut y sauter. */
export const POOL: Model = [
  box(0, -0.75, 0, 8.5, 1.05, 5.5, 0xd9b98a), box(0, 0.125, 0, 7.5, 0.5, 4.5, 0, { cut: true }), box(0, -0.75, 0, 7.5, 0.875, 4.5, 0x63cbe0), ...[-2.6, -0.9, 0.9, 2.6].map((x) => box(x, -0.7, 0, 0.25, 0.835, 4.5, 0x7fd8ea)),
  ...[-0.35, 0.35].map((z) => box(3.6, 0.125, z, 0.1, 1.1, 0.1, 0xe9ecef)), ...[0.4, 0.8].map((y) => box(3.6, y, 0, 0.1, 0.0625, 0.7, 0xe9ecef)),
  cyl(-1.7, 0.125, 0.6, 1.25, 0.32, 1.25, 0xffd84d), cyl(-1.7, 0.125, 0.6, 0.6, 0.4, 0.6, 0, { cut: true }), ball(-1.7, 0.4, 1.2, 0.5, 0.5, 0.5, 0xffe066), box(-1.7, 0.55, 1.5, 0.25, 0.125, 0.25, 0xff8f2e),
];
/** Chaise longue et sa serviette. */
export const LOUNGER: Model = [box(0, 0.25, 0.2, 0.8, 0.125, 1.6, WHITE), box(0, 0.45, -0.75, 0.8, 0.125, 0.8, WHITE, { turn: [0.6, 0, 0] }), box(0, 0.35, 0.3, 0.6, 0.07, 1.3, 0x4a8fbf), ...pair(box(0.3, 0, 0.8, 0.1, 0.25, 0.1, WHITE), box(0.3, 0, -0.4, 0.1, 0.25, 0.1, WHITE))];

/** Le grand chêne et sa cabane, une échelle et une balançoire. */
export const TREEHOUSE: Model = [
  cyl(0, 0, 0, 1.5, 4.5, 1.5, 0x7a5236, { taper: 0.75 }), ...pair(box(1.1, 3.5, 0, 1.9, 0.4, 0.4, 0x7a5236, { turn: [0, 0, 0.35] })), ball(-1.8, 4, -0.6, 3.6, 2.75, 3.6, 0x6fae4a), ball(1.9, 4.25, -0.9, 3.5, 2.75, 3.4, 0x5f9d43), ball(0, 5.5, -0.8, 4.4, 3, 4, 0x86c257),
  // Plancher, cabane et toit
  box(0, 2.75, 1, 3.5, 0.25, 3, PLANK), box(0, 3, 0.9, 2.5, 1.75, 2.2, 0xb98a5e), box(0, 3, 1.95, 0.875, 1.4, 0.25, 0x42291f), ...pair(box(1.25, 3.5, 0.9, 0.25, 0.75, 0.75, 0xffd27a, { glow: 'window' })), prism(0, 4.75, 0.9, 3.25, 1.25, 3, ROOF, { turn: [0, Math.PI / 2, 0] }),
  ...pair(box(1.65, 3, 2.4, 0.125, 0.75, 0.125, WHITE), box(1.1, 3.65, 2.4, 1.2, 0.125, 0.125, WHITE), box(0.3, 0, 2.7, 0.125, 3, 0.125, WOOD)), ...[0.4, 0.9, 1.4, 1.9, 2.4].map((y) => box(0, y, 2.7, 0.6, 0.125, 0.125, WOOD)),
  // Un pneu au bout d'une corde
  box(2.05, 1.1, 0, 0.0625, 2.9, 0.0625, 0xd9b98a), ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return box(2.05, 0.85 + Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.25, 0.25, 0.25, 0x23202a); }),
];

/** Hamac entre deux poteaux, un coussin et un livre oublié. */
export const HAMMOCK: Model = [
  ...pair(box(2.1, 0, 0, 0.25, 2, 0.25, WOOD)), ...Array.from({ length: 15 }, (_, i) => { const t = i / 7 - 1; return box(t * 1.75, 0.65 + 0.85 * t * t, 0, 0.27, 0.1, 1 - 0.35 * t * t, i % 2 ? WHITE : 0xe8722a); }), box(-1, 0.95, 0, 0.44, 0.25, 0.6, 0x3f8f8a), box(0.2, 0.77, 0.1, 0.32, 0.07, 0.25, 0xd8433f),
];
/** Foyer de pierre et ses deux rondins. */
export const FIRE_PIT: Model = [
  ...Array.from({ length: 9 }, (_, i) => ball(Math.cos(i * 0.7) * 0.75, 0, Math.sin(i * 0.7) * 0.75, 0.45, 0.38, 0.45, i % 2 ? 0x9a9da6 : 0x868a95)), cone(0, 0.1, 0, 0.75, 0.9, 0.75, 0xff9a3d, { glow: 'light' }), cone(0, 0.1, 0, 0.4, 0.6, 0.4, 0xffe08a, { glow: 'light' }),
  ...pair(cyl(1.7, 0, 0, 0.5, 0.45, 0.5, 0x8a5f3e), cyl(1.7, 0.44, 0, 0.44, 0.0625, 0.44, 0xd9b98a)), cyl(0, 0, 1.7, 0.5, 0.45, 0.5, 0x8a5f3e), cyl(0, 0.44, 1.7, 0.44, 0.0625, 0.44, 0xd9b98a),
];
/** Massif le long d'un mur, long de 3. */
export const BORDER: Model = [box(0, 0, 0, 3, 0.25, 0.875, 0x7a5236), box(0, 0, 0.44, 3, 0.31, 0.125, 0xcfc6b4), ...Array.from({ length: 7 }, (_, i): Prim[] => [round(-1.25 + i * 0.42, 0.2, -0.05, 0.4, 0.4 + (i % 3) * 0.14, 0.44, i % 2 ? 0x5f9d43 : 0x78b552), ball(-1.25 + i * 0.42, 0.55 + (i % 3) * 0.14, 0.05, 0.3, 0.26, 0.3, [0xf06a8a, 0xffd166, 0x8fb4f5, 0xffffff][i % 4])]).flat()];

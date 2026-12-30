import { box, cyl, pair, type Model, type Prim } from '../core/model';

const [ORANGE, CREAM, GLASS, COAL, SILL] = [0xf2842b, 0xfff3dc, 0x9fdcf0, 0x23202a, 0xb8591a];
/** Côté trottoir : à droite quand on regarde vers +z. */
const CURB = -1.25;

const pane = (z: number, length: number, x = 1.25): Prim => box(x, 1.375, z, 0.125, 1, length, GLASS, { glow: 'window' });

/** Le bus de la ville, 2,5 sur 8,5 mètres. Il roule vers +z, ses portes sont du côté du trottoir. */
export const BUS: Model = [
  box(0, 0.375, 0, 2.5, 2.375, 8.5, ORANGE), box(0, 0.375, 0, 2.625, 0.25, 8.625, SILL), box(0, 2.625, 0, 2.375, 0.25, 8.25, CREAM), box(0, 1, 0, 2.625, 0.25, 8.5, CREAM),
  // Vitres, de chaque côté, puis devant et derrière
  ...[-3.25, -1.625, 0, 1.625].flatMap((z) => [pane(z, 1.25), pane(z, 1.25, CURB)]), pane(3.25, 1.25),
  box(0, 1.25, 4.25, 2.125, 1.125, 0.125, GLASS, { glow: 'window' }), box(0, 1.5, -4.25, 1.875, 0.875, 0.125, GLASS, { glow: 'window' }),
  // Portes vitrées et leur montant
  box(CURB, 0.5, 2.75, 0.125, 1.875, 1.25, COAL), ...[2.4375, 3.0625].map((z) => box(CURB - 0.02, 0.625, z, 0.125, 1.625, 0.5, GLASS, { glow: 'window' })),
  // Girouette, phares, feux et rétroviseurs
  box(0, 2.5, 4.25, 1.875, 0.375, 0.25, COAL), ...[-0.5, -0.125, 0.25, 0.5].map((x) => box(x, 2.6, 4.35, 0.25, 0.125, 0.125, 0xffc531, { glow: 'light' })),
  ...pair(box(0.9, 0.7, 4.27, 0.375, 0.25, 0.125, 0xfff6d8, { glow: 'light' }), box(0.95, 0.7, -4.27, 0.25, 0.375, 0.125, 0xff3b30, { glow: 'light' }), box(1.375, 1.75, 4.2, 0.25, 0.5, 0.125, COAL)),
  // Roues, un peu en retrait
  ...[2.875 - 1.25, -2.625].flatMap((z) => [-1, 1].flatMap((s) => [
    cyl(s * 1.125, 0, z, 0.875, 0.875, 0.875, COAL, { turn: [0, 0, Math.PI / 2] }), cyl(s * 1.2, 0.25, z, 0.375, 0.375, 0.375, 0xd5dbe3, { turn: [0, 0, Math.PI / 2] }),
  ])),
];

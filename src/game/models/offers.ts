import { iconModel } from '../core/bitmap';
import { ball, box, cyl, prism, type Model } from '../core/model';

/** Ce qui porte une offre à trier, dans la ville. Tout regarde vers +z. */

const [WOOD, DARK, CORK, PAPER, OLD, INK, RIBBON] = [0x9a6a42, 0x6f4a2f, 0xd9b27c, 0xfffaf0, 0xe9dcc0, 0x8a94a6, 0xd8433f];

/** Hauteur du liège, et de quoi y poser une affiche. */
export const POSTER_AT = { y: 1.06, z: 0.19 } as const;

/** Panneau d'affichage : de vieux papiers y restent, même sans offre. */
export const NOTICE_BOARD: Model = [
  box(-0.94, 0, 0, 0.19, 2.25, 0.19, DARK), box(0.94, 0, 0, 0.19, 2.25, 0.19, DARK),
  box(0, 0.88, 0, 1.75, 1.25, 0.125, WOOD), box(0, 0.94, 0.0625, 1.62, 1.125, 0.125, CORK), prism(0, 2.19, 0, 2.38, 0.44, 0.69, 0x2f7ff0),
  box(-0.62, 1.62, 0.15, 0.31, 0.31, 0.0625, OLD), box(0.62, 1.06, 0.15, 0.31, 0.375, 0.0625, OLD), box(0.6, 1.7, 0.15, 0.25, 0.19, 0.0625, 0xcfe3ea),
];

/** Une mallette : on y reconnaît une offre d'emploi. */
const CASE: Model = [box(0, 0.33, 0.03, 0.375, 0.25, 0.0625, WOOD), box(0, 0.58, 0.03, 0.19, 0.0625, 0.0625, DARK), box(0, 0.44, 0.05, 0.0625, 0.0625, 0.0625, 0xf5b301)];

export const POSTER: Model = [
  box(0, 0, 0, 0.69, 0.94, 0.0625, PAPER), box(0, 0.75, 0.03, 0.69, 0.19, 0.0625, 0xf5b301), ...CASE,
  box(0, 0.22, 0.03, 0.44, 0.0625, 0.0625, INK), box(0, 0.1, 0.03, 0.44, 0.0625, 0.0625, INK), box(0, 0.88, 0.07, 0.09, 0.09, 0.09, RIBBON),
];

export const SCROLL: Model = [
  cyl(0, -0.5, 0, 0.31, 1, 0.31, PAPER, { turn: [0, 0, Math.PI / 2] }), ...[-0.5, 0.5].map((x) => cyl(x, -0.03, 0, 0.19, 0.0625, 0.19, OLD, { turn: [0, 0, Math.PI / 2] })),
  cyl(0, -0.09, 0, 0.375, 0.19, 0.375, RIBBON, { turn: [0, 0, Math.PI / 2] }), box(0, 0.16, 0, 0.25, 0.125, 0.125, RIBBON),
];

/** Couchée sur le sable, le goulot vers la mer. */
export const BOTTLE: Model = [
  cyl(0, -0.14, -0.1, 0.44, 0.75, 0.44, 0x6fc3a8, { turn: [Math.PI / 2, 0, 0] }), cyl(0, 0.13, 0.42, 0.19, 0.31, 0.19, 0x6fc3a8, { turn: [Math.PI / 2, 0, 0] }), cyl(0, 0.2, 0.6, 0.19, 0.125, 0.19, 0xb57a48, { turn: [Math.PI / 2, 0, 0] }),
  box(0, 0.44, -0.1, 0.19, 0.0625, 0.56, PAPER), box(0, 0.44, -0.1, 0.25, 0.09, 0.125, RIBBON),
];

export const STAR: Model = [...iconModel('star', 0.1, { glow: 'light', depth: 3 }), ball(0, 0.3, 0, 0.3, 0.3, 0.4, 0xfff3b0, { glow: 'light' })];

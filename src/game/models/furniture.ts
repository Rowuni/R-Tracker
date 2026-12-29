import { ball, box, cyl, pair, place, round, type Model, type Prim } from '../core/model';

/** Mobilier : dos contre le mur du fond (z négatif), face vers +z. */

const WOOD = 0xb57a48;
const WOOD_DARK = 0x8a5a38;
const INK = 0x32313f;

export const DESK: Model = [
  box(0, 0.85, 0, 2.2, 0.12, 1.1, WOOD),
  ...pair(box(0.95, 0, 0, 0.16, 0.86, 0.95, WOOD_DARK)),
  box(0, 0.35, -0.42, 1.8, 0.45, 0.08, WOOD_DARK),
];
/** Écran d'ordinateur, bien en face quand on s'assoit devant. */
export const SCREEN = { width: 1.44, height: 0.88, y: 1.72, z: -0.1 } as const;
export const computer = (screen: number): Model => [
  ...DESK,
  box(0, 0.97, -0.2, 0.56, 0.06, 0.32, 0xd9dde2),
  box(0, 1, -0.24, 0.12, 0.3, 0.08, 0xc3c9d0),
  box(0, 1.2, -0.2, 1.62, 1.04, 0.12, INK),
  box(0, 1.28, -0.14, 1.44, 0.88, 0.06, screen, { glow: 'light' }),
  ...[0, 1, 2].map((i) => box(-0.3 + i * 0.1, 1.98 - i * 0.18, -0.12, 0.6 + i * 0.12, 0.07, 0.05, 0xffffff, { glow: 'light' })),
  box(0, 0.97, 0.26, 0.75, 0.05, 0.26, 0xf1f3f5),
  round(0.55, 0.97, 0.28, 0.14, 0.07, 0.2, 0xf1f3f5),
];
/** Borne du centre d'emploi, ouverte sur le navigateur. */
export const TERMINAL_SCREEN = { width: 1.6, height: 1, y: 1.8, z: 0.1 } as const;
export const TERMINAL: Model = [
  box(0, 0, 0, 1.3, 0.2, 1, 0x23796e),
  box(0, 0.15, -0.1, 1, 1.05, 0.55, 0xf2f4f5),
  box(0, 1.16, -0.1, 1.8, 1.28, 0.3, 0x2f9e8f),
  box(0, 1.3, 0.05, 1.6, 1, 0.08, 0x9fe8f5, { glow: 'light' }),
  box(0, 2.06, 0.06, 1.36, 0.12, 0.08, 0xffffff, { glow: 'light' }),
  ...[0, 1, 2].map((i) => box(-0.36, 1.82 - i * 0.18, 0.06, 0.64, 0.07, 0.08, i ? 0xd6f5fb : 0xf2a03d, { glow: 'light' })),
  box(0, 1.02, 0.34, 0.9, 0.08, 0.35, 0xd5dade, { turn: [0.3, 0, 0] }),
];

/** Automate du centre d'emploi : il cherche avec une IA et le profil du joueur. */
export const AI_SCREEN = { width: 2.4, height: 1.5, y: 1.72, z: 0.1 } as const;
const PURPLE = 0x6d4fd8;
export const AI_CONSOLE: Model = [
  box(0, 0, 0, 2.9, 0.25, 1.1, 0x3b2f7a), box(0, 0.25, -0.05, 2.5, 0.7, 0.75, 0xf2f4f5), box(0, 0.5, 0.33, 2.1, 0.13, 0.06, 0x9f8bff, { glow: 'light' }),
  box(0, 0.86, -0.1, 2.7, 1.72, 0.34, PURPLE), box(0, 0.97, 0.05, 2.4, 1.5, 0.08, 0x1c2140, { glow: 'light' }),
  // Une bulle de conversation, puis les offres trouvées, cochées une à une
  box(-0.45, 2.1, 0.09, 1.2, 0.2, 0.06, 0x9f8bff, { glow: 'light' }), ...[0, 1, 2].flatMap((i) => [box(-0.95, 1.78 - i * 0.26, 0.09, 0.14, 0.14, 0.06, 0x7ee787, { glow: 'light' }), box(-0.05 - (i % 2) * 0.13, 1.8 - i * 0.26, 0.09, 1.4 - (i % 2) * 0.26, 0.09, 0.06, 0xf4f5f6, { glow: 'light' })]),
  // Ses bras et ses antennes : c'est un robot, plutôt content de son travail
  ...pair(cyl(1.45, 0.85, 0.1, 0.17, 0.75, 0.17, 0xb9bfca), ball(1.45, 0.72, 0.2, 0.32, 0.32, 0.32, PURPLE), cyl(0.9, 2.58, -0.1, 0.07, 0.3, 0.07, 0xb9bfca), ball(0.9, 2.84, -0.1, 0.19, 0.19, 0.19, 0xffc531, { glow: 'light' })),
];

export interface Column {
  color: number;
  cards: number;
}
const CARDS = [0xffffff, 0xfff3c9, 0xe4f1ff];
/** Grand tableau mural : un cadre de bois et du papier, où la page se déroule. */
export const frame = (width: number, height: number, y = 1, wood = WOOD_DARK, paper = 0xf7efdf): Model => [
  box(0, y - 0.14, 0, width + 0.28, height + 0.28, 0.14, wood),
  box(0, y, 0.05, width, height, 0.1, paper),
];
/** Fiches de couleur, à l'image du vrai pipeline. */
export const board = (all: readonly Column[], width: number, height: number, y = 1): Model => {
  // Chacun crée autant de colonnes qu'il veut : au-delà, elles seraient plus fines qu'un cube.
  const columns = all.slice(0, Math.floor((width - 0.2) / 0.26));
  const step = (width - 0.2) / Math.max(1, columns.length);
  const gap = Math.min(0.14, step * 0.3);
  const rows = Math.floor((height - 0.55) / 0.3);
  return [
    ...frame(width, height, y),
    ...columns.flatMap(({ color, cards }, i): Prim[] => {
      const x = (i - (columns.length - 1) / 2) * step;
      return [
        box(x, y + height - 0.3, 0.1, step - gap, 0.2, 0.08, color),
        ...Array.from({ length: Math.min(rows, cards) }, (_, k) => box(x, y + height - 0.62 - k * 0.3, 0.1, step - gap, 0.21, 0.08, CARDS[(i + k) % 3])),
      ];
    }),
  ];
};
/** Feuilles punaisées, une par élément à traiter. */
export const notes = (count: number, color: number, width: number, height: number, y = 1): Model => {
  const perRow = Math.floor((width - 0.2) / 0.62);
  const rows = Math.floor((height - 0.2) / 0.52);
  return [
    ...frame(width, height, y, WOOD_DARK, 0xd9b48a),
    ...Array.from({ length: Math.min(count, perRow * rows) }, (_, i): Prim[] => {
      const x = -((perRow - 1) * 0.62) / 2 + (i % perRow) * 0.62;
      const top = y + height - 0.56 - Math.floor(i / perRow) * 0.52;
      return [box(x, top, 0.1, 0.46, 0.4, 0.06, i % 3 ? 0xffffff : 0xfff3c9), box(x, top + 0.28, 0.13, 0.46, 0.09, 0.06, color), box(x - 0.05, top + 0.12, 0.13, 0.28, 0.05, 0.06, 0xb9bfca)];
    }).flat(),
  ];
};
/** Ardoise du café, avec sa question du jour. */
export const chalkboard = (width: number, height: number, y = 1): Model => [
  ...frame(width, height, y, WOOD, 0x35504a),
  ...[0.75, 0.55, 0.85].map((w, i) => box((w - 1) * 0.3, y + height - 0.55 - i * 0.32, 0.1, width * w * 0.8, 0.07, 0.04, 0xe9f2ec)),
  box(-width / 2 + 0.35, y + 0.2, 0.1, 0.3, 0.3, 0.04, 0xf2b8a0), box(width / 2 - 0.4, y - 0.04, 0.18, 0.4, 0.07, 0.1, 0xffffff),
];
/** Colonnes de cubes : l'entonnoir des vraies candidatures, à l'échelle. */
export const funnel = (values: readonly number[]): Model => {
  const max = Math.max(1, ...values);
  return [
    box(0, 0, 0, 3.2, 0.5, 0.9, 0x7a4b2c), box(0, 0.48, 0, 3.4, 0.1, 1.05, 0xf6e6d0),
    ...values.map((value, i) => box((i - (values.length - 1) / 2) * 0.62, 0.58, 0, 0.44, value === 0 ? 0.06 : Math.max(0.125, (value / max) * 1.5), 0.44, [0x3b82f6, 0x8b5cf6, 0xf2842b, 0x14b8a6, 0xffc531][i % 5])),
  ];
};
export const SHELF: Model = [
  box(0, 0, 0, 2.2, 2.6, 0.5, WOOD_DARK), box(0, 0.12, 0.06, 1.96, 2.34, 0.42, 0x6b452d),
  ...[0.85, 1.65].map((y) => box(0, y, 0.2, 2, 0.1, 0.46, WOOD)),
  ...[0.12, 0.95, 1.75].flatMap((y, row) => Array.from({ length: 8 }, (_, i) => box(-0.82 + i * 0.235, y, 0.24, 0.18, 0.44 + ((i * 5 + row) % 3) * 0.07, 0.34, [0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f, 0x8f6fb0][(i + row * 2) % 5]))),
];
export const PLANT: Model = [cyl(0, 0, 0, 0.6, 0.55, 0.6, 0xd9805f, { taper: 1.2 }), round(0, 0.5, 0, 0.9, 1.1, 0.9, 0x5f9d43), round(0.2, 1.1, 0.1, 0.6, 0.7, 0.6, 0x78b552)];
export const BED: Model = [
  box(0, 0.12, 0, 2, 0.4, 3, WOOD), box(0, 0.5, 0.05, 1.86, 0.28, 2.8, 0xffffff), box(0, 0.56, 0.5, 1.96, 0.3, 1.96, 0x6fa3c7), box(0, 0.6, -0.36, 1.96, 0.28, 0.3, 0xe8f1f7),
  round(0, 0.76, -1, 1.3, 0.3, 0.6, 0xffffff), box(0, 0, -1.5, 2.1, 1.4, 0.18, WOOD_DARK),
];
export const WARDROBE: Model = [
  box(0, 0, 0, 1.9, 2.7, 0.8, WOOD), ...pair(box(0.46, 0.2, 0.4, 0.82, 2.3, 0.08, 0xc98d5a), ball(0.12, 1.25, 0.46, 0.12, 0.12, 0.1, 0xf2c14e)),
  box(0, 2.65, 0, 2.1, 0.16, 0.95, WOOD_DARK),
  // Un chapeau oublié dessus
  cyl(0.4, 2.8, 0, 0.7, 0.06, 0.7, 0x2b2733), cyl(0.4, 2.84, 0, 0.44, 0.44, 0.44, 0x2b2733),
];
export const SOFA: Model = [round(0, 0.1, 0, 2.7, 0.6, 1.1, 0xd9805f), round(0, 0.35, -0.42, 2.7, 0.95, 0.42, 0xc96d4d), ...pair(round(1.25, 0.2, 0, 0.42, 0.72, 1.15, 0xc96d4d))];
export const RUG = (color: number, w = 4, d = 3): Model => [cyl(0, 0, 0, w, 0.05, d, color), cyl(0, 0.01, 0, w * 0.76, 0.055, d * 0.76, 0xfdf3e0), cyl(0, 0.02, 0, w * 0.52, 0.06, d * 0.52, color)];
export const FRIDGE: Model = [round(0, 0, 0, 1.1, 2.2, 0.9, 0x8fc7b8), box(0, 1.35, 0.44, 0.9, 0.05, 0.06, 0x5f9a8b), box(0.36, 1.5, 0.46, 0.08, 0.34, 0.08, 0xffffff), box(0.36, 0.9, 0.46, 0.08, 0.34, 0.08, 0xffffff)];
/** Dessus d'un comptoir : assez bas pour qu'un habitant debout derrière lui se voie jusqu'à la taille. */
export const COUNTER = 0.6875;
export const counter = (width: number, color: number, top = 0xf6e6d0): Model => [box(0, 0, 0, width, 0.5625, 0.9, color), box(0, 0.5625, 0, width + 0.2, 0.125, 1.1, top), box(0, 0.125, 0.44, width - 0.3, 0.3125, 0.0625, 0xffffff)];
export const PLANT_LAMP: Model = [cyl(0, 0, 0, 0.5, 0.08, 0.5, INK), cyl(0, 0.05, 0, 0.07, 1.8, 0.07, INK), cyl(0, 1.7, 0, 0.75, 0.5, 0.75, 0xffe3a0, { taper: 0.6, glow: 'light' })];
export const LETTERS: Model = [
  box(0, 0, 0, 3.4, 2.5, 0.5, 0x2f5fa8),
  ...Array.from({ length: 15 }, (_, i): Prim[] => {
    const x = -1.3 + (i % 5) * 0.65;
    const y = 0.2 + Math.floor(i / 5) * 0.75;
    return [box(x, y, 0.08, 0.56, 0.6, 0.42, 0x24487f), ...(i % 3 ? [box(x, y + 0.04, 0.16, 0.42, 0.26, 0.3, 0xfffaf0, { turn: [0.1, 0, 0] })] : [])];
  }).flat(),
];
export const PARCELS: Model = [box(0, 0, 0, 1, 0.75, 0.9, 0xc99a62), box(0, 0, 0, 0.16, 0.77, 0.92, 0xe9d3ad), box(0.15, 0.75, 0, 0.7, 0.5, 0.6, 0xb98850), box(0.15, 0.75, 0, 0.12, 0.52, 0.62, 0xe9d3ad)];
export const WORKBENCH: Model = [
  box(0, 0.85, 0, 3.8, 0.16, 1, WOOD), ...pair(box(1.7, 0, 0, 0.2, 0.86, 0.85, WOOD_DARK)), box(0, 0.2, 0, 3.4, 0.1, 0.8, WOOD_DARK),
  cyl(1.4, 1, 0.1, 0.6, 0.14, 0.6, 0xb5bfc9), box(-1.3, 1, 0.1, 0.8, 0.26, 0.45, 0xd8433f), box(-1.3, 1.24, 0.1, 0.36, 0.08, 0.1, INK),
];
/** Panneau d'outils au-dessus de l'établi. */
export const pegboard = (width: number, height: number, y: number): Model => [
  ...frame(width, height, y, 0x4b5f70, 0x6d8598),
  box(-1.1, y + 0.7, 0.1, 0.14, 0.9, 0.08, 0xd8433f), box(-1.1, y + 1.5, 0.12, 0.5, 0.22, 0.1, 0xb5bfc9),
  box(-0.35, y + 0.6, 0.1, 0.12, 1.1, 0.08, 0xb5bfc9), cyl(0.45, y + 1.15, 0.1, 0.8, 0.1, 0.8, 0xf2a03d, { turn: [Math.PI / 2, 0, 0] }), cyl(0.45, y + 1.4, 0.12, 0.3, 0.1, 0.3, 0x4b5f70, { turn: [Math.PI / 2, 0, 0] }),
  box(1.2, y + 0.6, 0.1, 0.14, 1.1, 0.08, 0xf2b632),
];
export const COFFEE: Model = [
  ...counter(3.6, 0x4a7f6a),
  ...place([
    box(-1.2, 0, 0, 1.1, 0.85, 0.65, 0xd5dbe3), box(-1.2, 0.15, 0.34, 0.7, 0.36, 0.06, INK), cyl(-1.2, 0, 0.45, 0.2, 0.2, 0.2, 0xffffff),
    cyl(-0.45, 0, -0.1, 0.24, 0.26, 0.24, 0xe0705f),
    cyl(1.4, 0, 0.05, 0.6, 0.05, 0.6, 0xffffff), round(1.4, 0.05, 0.05, 0.42, 0.24, 0.42, 0xc98d5a),
  ], 0, COUNTER, 0),
];
export const TABLE: Model = [cyl(0, 0.8, 0, 1.3, 0.1, 1.3, WOOD), cyl(0, 0, 0, 0.16, 0.82, 0.16, WOOD_DARK), cyl(0, 0, 0, 0.7, 0.08, 0.7, WOOD_DARK), cyl(0.25, 0.9, 0.1, 0.2, 0.2, 0.2, 0xffffff)];
export const STOOL: Model = [cyl(0, 0.5, 0, 0.6, 0.12, 0.6, 0xe0705f), cyl(0, 0, 0, 0.12, 0.52, 0.12, INK)];

/** Bureau d'une candidature : son dossier ouvert sur un pupitre, à la couleur de son étape. */
export const DOSSIER = { width: 1.6, height: 1, y: 1.6, z: 0.14 } as const;
export const folderDesk = (color: number): Model => [
  ...DESK,
  box(0, 0.97, -0.1, 0.9, 0.08, 0.4, WOOD_DARK),
  box(0, 1.02, -0.1, 1.76, 1.14, 0.1, color), box(-0.55, 2.14, -0.1, 0.6, 0.14, 0.1, color),
  box(0, 1.1, -0.05, 1.6, 1, 0.08, 0xfffaf0),
  box(-0.3, 1.86, 0, 0.8, 0.09, 0.03, INK), ...[0, 1, 2, 3].map((i) => box(-0.1, 1.68 - i * 0.14, 0, i === 3 ? 0.7 : 1.2, 0.05, 0.03, 0xb9bfca)), box(0.55, 1.8, 0, 0.26, 0.2, 0.03, color),
  cyl(0.9, 0.97, 0.3, 0.2, 0.22, 0.2, 0xffffff), box(-0.85, 0.97, 0.32, 0.34, 0.05, 0.05, 0xf2b632),
  ...place([box(0, 0.45, 0, 0.7, 0.1, 0.6, 0x4b5563), cyl(0, 0, 0, 0.1, 0.46, 0.1, INK), box(0, 0.5, 0.28, 0.66, 0.6, 0.1, 0x4b5563)], 0, 0, 1.5),
];

/** Toile d'araignée dans un angle : vers `s`, et vers le bas depuis `y`. */
export const cobweb = (s: number, y: number, size: number): Model => [
  ...[1, 2, 3].flatMap((ring) => {
    const steps = Math.round((ring / 3) * size * 8);
    return Array.from({ length: steps }, (_, i) => box(-s * ((i + 0.5) / steps) * (ring / 3) * size, y - (1 - (i + 0.5) / steps) * (ring / 3) * size, 0, 0.0625, 0.0625, 0.0625, 0xffffff));
  }),
  ...[0.35, 0.8, 1.6].flatMap((slope) => Array.from({ length: Math.round(size * 9) }, (_, i) => box(-s * (i / 9) * Math.min(1, 1 / slope) * 0.75, y - (i / 9) * Math.min(1, slope) * 0.75, 0, 0.0625, 0.0625, 0.0625, 0xf4f1ea))),
];
/** Mouton de poussière. */
export const DUST: Model = [round(0, 0, 0, 0.5, 0.18, 0.4, 0xa8a296), round(0.18, 0, 0.12, 0.3, 0.13, 0.25, 0xb8b2a6), round(-0.2, 0, -0.08, 0.25, 0.1, 0.2, 0x9b9589)];
/** Plante oubliée depuis longtemps. */
export const WITHERED: Model = [cyl(0, 0, 0, 0.6, 0.55, 0.6, 0x9d8478, { taper: 1.2 }), cyl(0, 0.5, 0, 0.07, 0.6, 0.07, 0x7a6248), ...[-1, 1].map((s) => cyl(s * 0.14, 0.75, 0, 0.06, 0.45, 0.06, 0x7a6248, { turn: [0, 0, -s * 0.7] })), box(0.3, 0.02, 0.35, 0.18, 0.04, 0.12, 0x9a7a4a), box(-0.38, 0.02, 0.2, 0.16, 0.04, 0.12, 0x8a6a42), box(0.32, 0.98, 0, 0.16, 0.1, 0.1, 0x9a7a4a)];

export const DOORMAT: Model = [box(0, 0, 0, 2.4, 0.06, 1.1, 0x7a5236), box(0, 0.01, 0, 2.1, 0.06, 0.8, 0xa5714a), ...pair(box(0.3, 0.02, 0.1, 0.5, 0.06, 0.12, 0xf3ead7, { turn: [0, 0.7, 0] }))];
/** Coins lumineux au sol : ici, il se passe quelque chose. */
export const PAD: Model = [...pair(
  box(0.6, 0, 0.62, 0.32, 0.03, 0.08, 0xffd166, { glow: 'light' }), box(0.72, 0, 0.5, 0.08, 0.03, 0.32, 0xffd166, { glow: 'light' }),
  box(0.6, 0, -0.62, 0.32, 0.03, 0.08, 0xffd166, { glow: 'light' }), box(0.72, 0, -0.5, 0.08, 0.03, 0.32, 0xffd166, { glow: 'light' }),
)];
export const ARROW: Model = [0, 1, 2, 3].map((i) => box(0, i * 0.09, 0, 0.09 + i * 0.18, 0.09, 0.18, 0xffc531, { glow: 'light' })).concat(box(0, 0.36, 0, 0.27, 0.2, 0.18, 0xffc531, { glow: 'light' }));

import { ball, box, cone, cyl, pair, round, type Model, type Prim } from '../core/model';
import type { Industry } from '../industries';
import { MOCHI } from './mochi';

/** Partie d'un personnage : ses formes sont placées par rapport à son articulation. */
export interface Part {
  model: Model;
  pivot: readonly [number, number, number];
  parent?: string;
}
export type Rig = Readonly<Record<string, Part>>;


const INK = 0x2a1d17;
const WHITE = 0xffffff;

const eye = (x: number, y: number, z: number, size = 0.13) => [
  ball(x, y, z, size, size * 1.15, size * 0.7, INK),
  ball(x + size * 0.18, y + size * 0.62, z + size * 0.28, size * 0.38, size * 0.38, size * 0.3, WHITE),
];

/** Où se pose le couvre-chef du renard, dans le repère de sa tête. */
export const HAT_AT = [0, 0.47, 0.12] as const;

const FOX_FUR = 0xf07a2c;
const FOX_DARK = 0x42291f;
const CREAM = 0xfff3e2;
const SCARF = 0x1f8f80;

const foxLeg = (x: number, z: number): Part => ({
  pivot: [x, 0.42, z],
  model: [box(0, -0.2, 0, 0.22, 0.26, 0.26, FOX_FUR), box(0, -0.42, 0, 0.19, 0.25, 0.19, FOX_DARK), box(0, -0.42, 0.06, 0.19, 0.1, 0.25, FOX_DARK)],
});
const foxEar = (x: number): Part => ({
  parent: 'head', pivot: [x, 0.42, 0.02],
  model: [cone(0, 0, 0, 0.34, 0.5, 0.22, FOX_FUR), cone(0, 0.03, 0.07, 0.2, 0.3, 0.12, FOX_DARK), cone(0, 0.27, 0, 0.17, 0.24, 0.14, FOX_DARK)],
});

/** Le renard de R-Tracker, tel que la nature l'a fait : ce qu'il porte vient de la garde-robe. Il regarde vers +z. */
const FOX: Rig = {
  body: {
    pivot: [0, 0.4, -0.35],
    model: [
      round(0, -0.05, 0.34, 0.58, 0.54, 1.08, FOX_FUR),
      round(0, -0.07, 0.66, 0.44, 0.44, 0.42, CREAM),
      // Cou, et sa collerette claire
      round(0, 0.24, 0.72, 0.48, 0.3, 0.38, FOX_FUR), round(0, 0.14, 0.84, 0.36, 0.34, 0.22, CREAM),
    ],
  },
  head: {
    pivot: [0, 0.86, 0.44],
    model: [
      round(0, -0.1, 0.1, 0.78, 0.62, 0.6, FOX_FUR),
      // Joues claires, dans la masse, avec une petite touffe de chaque côté
      ...pair(box(0.22, -0.06, 0.3, 0.26, 0.19, 0.19, CREAM), box(0.39, -0.02, 0.17, 0.07, 0.13, 0.19, CREAM)),
      box(0, -0.06, 0.5, 0.26, 0.17, 0.32, CREAM), box(0, 0.09, 0.47, 0.17, 0.07, 0.28, FOX_FUR),
      box(0, 0.05, 0.66, 0.13, 0.12, 0.08, INK),
      ...pair(...eye(0.22, 0.17, 0.38, 0.14)),
    ],
  },
  earL: foxEar(0.27),
  earR: foxEar(-0.27),
  legFL: foxLeg(0.17, 0.32),
  legFR: foxLeg(-0.17, 0.32),
  legBL: foxLeg(0.19, -0.38),
  legBR: foxLeg(-0.19, -0.38),
  tail: { parent: 'body', pivot: [0, 0.28, -0.16], model: [round(0, -0.1, -0.12, 0.2, 0.2, 0.36, FOX_FUR), round(0, -0.18, -0.42, 0.38, 0.38, 0.5, FOX_FUR)] },
  tailTip: { parent: 'tail', pivot: [0, 0, -0.56], model: [round(0, -0.2, -0.12, 0.44, 0.42, 0.44, FOX_FUR), round(0, -0.15, -0.42, 0.34, 0.32, 0.36, CREAM)] },
};
/** Nouée au cou, un pan sur le côté. */
const KNOTTED: Model = [round(0, 0.3, 0.76, 0.64, 0.24, 0.44, SCARF), box(0.17, 0.02, 0.95, 0.17, 0.36, 0.08, SCARF), box(0.17, 0.02, 0.95, 0.17, 0.07, 0.09, CREAM)];
/** Pelages : couleur du dos, puis des pattes et du bout des oreilles. */
export const COATS = {
  fox: { fur: FOX_FUR, dark: FOX_DARK, light: CREAM },
  arctic: { fur: 0xf3f6fa, dark: 0x9fb0c4, light: 0xffffff },
  silver: { fur: 0x4a5162, dark: 0x23262f, light: 0xd9dde2 },
  sakura: { fur: 0xf7a8c0, dark: 0x8c4a63, light: 0xfff1f5 },
} as const;
export type CoatId = keyof typeof COATS;

/** Bleu, blanc, rouge : R-Tracker est fait en France. */
const FRANCE = { blue: 0x1f3fa0, white: 0xffffff, red: 0xe1252f } as const;
export const SCARVES = { none: FOX_FUR, teal: SCARF, france: FRANCE.blue, red: 0xd8433f, blue: 0x2f5fa8, violet: 0x8b5cf6, gold: 0xffc531, white: 0xf5f1e6 } as const;
export type ScarfId = keyof typeof SCARVES;

/** Le tour de cou en trois bandes, l'une sur l'autre ; le pan qui pend, côte à côte. */
function tricolor(p: Prim): Prim[] {
  const [[x, y, z], [w, h, d]] = [p.at, p.size];
  const colors = [FRANCE.blue, FRANCE.white, FRANCE.red];
  if (p.kind === 'round') return [{ ...p, color: colors[0] }, { ...p, size: [w * 1.01, h * 0.62, d * 1.01], at: [x, y + h * 0.02, z], color: colors[1] }, { ...p, size: [w * 1.02, h * 0.4, d * 1.02], at: [x, y - h * 0.3, z], color: colors[2] }];
  return colors.map((color, i) => ({ ...p, at: [x + (1 - i) * 0.0625, y, z] as const, size: [0.0625, h, d] as const, color }));
}

/** Le même renard, dans une autre tenue. */
export function foxRig(coat: CoatId, scarf: ScarfId): Rig {
  const { fur, dark, light } = COATS[coat];
  const colors = new Map<number, number>([[FOX_FUR, fur], [FOX_DARK, dark], [CREAM, light], [SCARF, SCARVES[scarf]]]);
  const worn = scarf === 'none' ? [] : scarf === 'france' ? KNOTTED.flatMap((p) => (p.color === SCARF ? tricolor(p) : [p])) : KNOTTED;
  const rig: Rig = { ...FOX, body: { ...FOX.body, model: [...FOX.body.model, ...worn] } };
  return Object.fromEntries(Object.entries(rig).map(([name, part]) => [name, { ...part, model: part.model.map((p) => ({ ...p, color: colors.get(p.color) ?? p.color })) }]));
}

/** Pattes qui tiennent le carnet, vues de près. */
export const PAW: Model = [round(0, 0, 0, 0.17, 0.16, 0.13, FOX_DARK), ...[-0.05, 0, 0.05].map((x) => box(x, 0.12, 0.03, 0.03, 0.05, 0.08, 0x6b4534))];

export const HATS = {
  none: [],
  mandarin: [
    ball(0, 0, 0, 0.36, 0.32, 0.36, 0xff8f2e),
    cyl(0, 0.3, 0, 0.05, 0.07, 0.05, 0x5b7a2f),
    ball(0.09, 0.32, 0, 0.18, 0.05, 0.11, 0x6fae3d, { turn: [0, 0, 0.3] }),
  ],
  cap: [
    ball(0, -0.12, -0.02, 0.6, 0.42, 0.62, 0x3c78c8),
    box(0, 0.04, 0.36, 0.44, 0.06, 0.34, 0x2c5fa6, { turn: [0.12, 0, 0] }),
    ball(0, 0.27, -0.02, 0.09, 0.07, 0.09, WHITE),
  ],
  beanie: [
    ball(0, -0.16, 0, 0.64, 0.62, 0.66, 0xc9485b),
    cyl(0, -0.03, 0, 0.7, 0.16, 0.7, 0xf6e7d2),
    ball(0, 0.4, 0, 0.22, 0.22, 0.22, 0xf6e7d2),
  ],
  flower: [
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = (i / 7) * Math.PI * 2;
      return ball(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.26, 0.2, 0.17, 0.2, [0xff7d9c, 0xffd166, 0xffffff, 0xb28dff][i % 4]);
    }),
  ],
  helmet: [
    ball(0, -0.18, 0, 0.68, 0.62, 0.72, 0xffc531),
    cyl(0, 0, 0.04, 0.78, 0.07, 0.86, 0xf2a900),
    box(0, 0.16, 0, 0.12, 0.28, 0.62, 0xf2a900),
  ],
  pirate: [
    round(0, 0, 0, 0.86, 0.26, 0.34, 0x26262e),
    round(0, 0.12, 0, 0.5, 0.3, 0.3, 0x26262e),
    box(0, 0.03, 0.17, 0.8, 0.05, 0.04, 0xf2c14e),
    ball(0, 0.14, 0.15, 0.18, 0.18, 0.08, WHITE),
  ],
  topHat: [
    cyl(0, 0, 0, 0.78, 0.06, 0.78, 0x2b2733),
    cyl(0, 0.05, 0, 0.5, 0.52, 0.5, 0x2b2733, { taper: 1.1 }),
    cyl(0, 0.08, 0, 0.53, 0.11, 0.53, 0xd8433f),
  ],
  crown: [
    cyl(0, 0, 0, 0.56, 0.2, 0.56, 0xffcb3d, { taper: 1.08 }),
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return cone(Math.cos(a) * 0.25, 0.18, Math.sin(a) * 0.25, 0.14, 0.2, 0.14, 0xffcb3d);
    }),
    ball(0, 0.04, 0.27, 0.12, 0.12, 0.08, 0xe0445a),
  ],
  // Quartiers de couleur, visière et petit mât : l'hélice tourne à part.
  propeller: [
    ball(0, -0.12, -0.02, 0.6, 0.44, 0.62, 0xd8433f),
    ball(0, -0.12, -0.02, 0.22, 0.45, 0.64, 0xffc531), ball(0, -0.12, -0.02, 0.62, 0.45, 0.2, 0xffc531),
    box(0, 0.04, 0.36, 0.44, 0.06, 0.34, 0x2f5fa8, { turn: [0.12, 0, 0] }),
    cyl(0, 0.3, -0.02, 0.07, 0.26, 0.07, 0x2b3347),
  ],
} as const satisfies Record<string, Model>;
export type HatId = keyof typeof HATS;
/** Hélice de la casquette, posée en haut de son mât. */
export const PROPELLER: Model = [...pair(box(0.31, -0.03, 0, 0.5, 0.0625, 0.19, 0x3fa77c)), box(0, -0.06, 0, 0.13, 0.125, 0.13, 0xffc531)];
export const PROPELLER_AT = [0, 0.56, -0.02] as const;

export type Species = 'owl' | 'turtle' | 'pigeon' | 'otter' | 'beaver' | 'axolotl' | 'rabbit' | 'cat' | 'frog' | 'bear' | 'raccoon' | 'penguin' | 'panda' | 'mochi' | 'hedgehog' | 'skeleton';

interface Look {
  fur: number;
  belly: number;
  outfit?: number;
  extras?: Model;
  head?: Model;
}

const beak = (color: number, w = 0.16, d = 0.2) => cone(0, 0.24, 0.36, w, d, 0.12, color, { turn: [Math.PI / 2, 0, 0]});
const muzzle = (color: number, nose = INK) => [round(0, 0.12, 0.28, 0.3, 0.2, 0.18, color), round(0, 0.24, 0.36, 0.1, 0.07, 0.06, nose)];
const roundEars = (color: number, inner: number, size = 0.22) => pair(ball(0.25, 0.48, 0, size, size, 0.12, color), ball(0.25, 0.52, 0.04, size * 0.55, size * 0.55, 0.08, inner));
const pointyEars = (color: number, inner: number) => pair(cone(0.21, 0.5, 0, 0.24, 0.28, 0.14, color), cone(0.21, 0.52, 0.04, 0.13, 0.18, 0.1, inner));

const LOOKS: Readonly<Record<Exclude<Species, 'mochi' | 'skeleton'>, Look>> = {
  owl: {
    fur: 0x8f6a4a, belly: 0xe9d3ad, outfit: 0x4a6fa5,
    head: [
      ...pair(ball(0.16, 0.14, 0.24, 0.32, 0.34, 0.16, 0xf5e6c8), cone(0.24, 0.5, 0, 0.14, 0.2, 0.12, 0x6f4f35, { turn: [0, 0, -0.3] })),
      beak(0xf0a030, 0.12, 0.14),
      // Lunettes
      ...pair(box(0.16, 0.42, 0.33, 0.28, 0.04, 0.03, 0x32313f), box(0.16, 0.19, 0.33, 0.28, 0.04, 0.03, 0x32313f), box(0.29, 0.21, 0.33, 0.04, 0.24, 0.03, 0x32313f)),
    ],
  },
  turtle: {
    fur: 0x86b56a, belly: 0xf0dfa2,
    extras: [round(0, 0.24, -0.26, 0.74, 0.74, 0.4, 0x5b7f4a), round(0, 0.38, -0.42, 0.46, 0.46, 0.2, 0x7fa35f), box(0.1, 0.3, 0.27, 0.12, 0.52, 0.04, 0x3a63b0, { turn: [0, 0, 0.5] })],
    head: [...muzzle(0x9dc97f, 0x55743f), cyl(0, 0.54, 0, 0.62, 0.06, 0.62, 0x2b2733), cyl(0, 0.58, 0, 0.4, 0.3, 0.4, 0x2b2733)],
  },
  pigeon: {
    fur: 0x8d9bb5, belly: 0xd5dcea, outfit: 0xf2b632,
    head: [beak(0xf2a65a, 0.13, 0.18), cyl(0, 0.5, 0, 0.58, 0.16, 0.58, 0x2f5fa8), box(0, 0.48, 0.32, 0.42, 0.05, 0.24, 0x24487f), box(0, 0.56, 0.3, 0.14, 0.1, 0.03, 0xf2c14e)],
  },
  otter: {
    fur: 0x7c5639, belly: 0xd9b48a, outfit: 0x2f4d7e,
    extras: [box(0, 0.62, 0.26, 0.3, 0.1, 0.05, WHITE), round(0, 0.1, -0.36, 0.2, 0.2, 0.5, 0x6b4a30)],
    head: [...muzzle(0xe6caa2), ...roundEars(0x7c5639, 0xd9b48a, 0.16), cyl(0, 0.48, 0, 0.62, 0.2, 0.62, WHITE, { taper: 1.15 }), cyl(0, 0.46, 0.04, 0.64, 0.08, 0.72, 0x1f2f4d), ball(0, 0.52, 0.34, 0.12, 0.12, 0.05, 0xf2c14e)],
  },
  beaver: {
    fur: 0x8a5a3c, belly: 0xc89a6b, outfit: 0x4478a8,
    extras: [box(0, 0.12, -0.42, 0.36, 0.1, 0.5, 0x55392a), ...pair(box(0.16, 0.44, 0.28, 0.08, 0.36, 0.05, 0x35618c))],
    head: [...muzzle(0xb9855a), box(0, 0.03, 0.36, 0.13, 0.13, 0.04, WHITE), ...roundEars(0x8a5a3c, 0xc89a6b, 0.16), ball(0, 0.3, 0, 0.68, 0.42, 0.66, 0xffc531), cyl(0, 0.46, 0.04, 0.76, 0.05, 0.8, 0xf2a900)],
  },
  axolotl: {
    fur: 0xffb3c6, belly: 0xffdbe4, outfit: 0x6b4a3a,
    head: [
      ...pair(
        box(0.42, 0.36, -0.04, 0.24, 0.07, 0.07, 0xf0567e, { turn: [0, 0, 0.5] }),
        box(0.45, 0.24, -0.04, 0.26, 0.07, 0.07, 0xf0567e, { turn: [0, 0, 0.1] }),
        box(0.42, 0.11, -0.04, 0.24, 0.07, 0.07, 0xf0567e, { turn: [0, 0, -0.3] }),
        ball(0.24, 0.12, 0.27, 0.12, 0.08, 0.06, 0xff8fab),
      ),
      box(0, 0.13, 0.31, 0.2, 0.04, 0.04, 0xc2476a),
    ],
  },
  rabbit: { fur: 0xf2ece4, belly: 0xffffff, outfit: 0x7bb6a4, head: [...muzzle(0xffffff, 0xf08ca0), ...pair(round(0.15, 0.5, -0.02, 0.15, 0.52, 0.12, 0xf2ece4), round(0.15, 0.56, 0.04, 0.08, 0.36, 0.06, 0xf5b5c0))] },
  cat: { fur: 0x6a7086, belly: 0xe8eaf0, outfit: 0x6a5acd, extras: [round(0.1, 0.2, -0.36, 0.12, 0.6, 0.12, 0x575c70, { turn: [-0.4, 0, 0] })], head: [...muzzle(0xe8eaf0, 0xd86a6a), ...pointyEars(0x6a7086, 0xf5b5a0), box(0, 0.48, 0.18, 0.08, 0.14, 0.24, 0x4d5264)] },
  hedgehog: {
    fur: 0xe6c9a0, belly: 0xf7e8cc, outfit: 0x7d4fb3,
    extras: [round(0, 0.16, -0.2, 0.74, 0.72, 0.36, 0x5b4636), ...[0, 1, 2].flatMap((row) => [-0.24, 0, 0.24].map((x) => cone(x, 0.26 + row * 0.2, -0.36, 0.13, 0.2, 0.13, 0x77604c, { turn: [-1.2, 0, 0] })))],
    head: [round(0, 0.12, -0.12, 0.8, 0.6, 0.46, 0x5b4636), ...[-0.24, -0.08, 0.08, 0.24].map((x) => cone(x, 0.62, -0.1, 0.13, 0.2, 0.13, 0x77604c)), ...muzzle(0xf7e8cc), ...roundEars(0xe6c9a0, 0xc99a6b, 0.16), box(0, 0.54, 0.22, 0.44, 0.09, 0.14, 0x9a6fd0)],
  },
  frog: { fur: 0x6fbf5e, belly: 0xdff0b5, outfit: 0xd9655b, head: [...pair(ball(0.2, 0.44, 0.08, 0.26, 0.26, 0.24, 0x6fbf5e)), box(0, 0.12, 0.31, 0.38, 0.04, 0.05, 0x3f7a3a)] },
  bear: { fur: 0x6e4b3a, belly: 0xb58a68, outfit: 0xc9584c, head: [...muzzle(0xc79c78), ...roundEars(0x6e4b3a, 0xb58a68)] },
  panda: { fur: 0xf6f4ef, belly: 0xffffff, outfit: 0x35343f, head: [...muzzle(0xffffff), ...pair(round(0.17, 0.18, 0.25, 0.24, 0.26, 0.14, 0x35343f)), ...roundEars(0x35343f, 0x5a5866)] },
  // Le sage de l'étang, un raton laveur roux : pas de vêtements, il est dans son bain
  raccoon: {
    fur: 0xc9642b, belly: 0xf0cfa4,
    extras: [round(0, 0.16, -0.4, 0.24, 0.26, 0.3, 0xc9642b), round(0, 0.17, -0.6, 0.22, 0.24, 0.18, 0x5c2c1a), round(0, 0.18, -0.74, 0.2, 0.22, 0.16, 0xc9642b)],
    head: [...muzzle(0xfdf1e2), ...pair(round(0.17, 0.18, 0.25, 0.28, 0.24, 0.16, 0x5c2c1a), box(0.2, 0.42, 0.3, 0.2, 0.07, 0.06, 0xfdf1e2)), ...roundEars(0xc9642b, 0xfdf1e2, 0.2)],
  },
  penguin: { fur: 0x35405a, belly: 0xffffff, outfit: undefined, extras: [box(0, 0.62, 0.24, 0.5, 0.12, 0.16, 0xd8433f)], head: [ball(0, 0.04, 0.12, 0.52, 0.46, 0.42, WHITE), beak(0xf5a12d)] },
};

const BONE = 0xf1ecdc;
const HOLLOW = 0x2b2622;
const bone = (x: number, length: number): Model => [box(0, -length, 0, 0.0625, length, 0.0625, BONE), ball(x * 0.02, -length - 0.03, 0.02, 0.15, 0.11, 0.17, BONE), ball(0, -0.06, 0, 0.13, 0.11, 0.13, BONE)];
/** Il attendait une réponse, lui aussi. */
const SKELETON: Rig = {
  body: {
    pivot: [0, 0, 0],
    model: [
      box(0, 0.18, -0.05, 0.0625, 0.58, 0.0625, BONE), round(0, 0.16, 0, 0.36, 0.13, 0.22, BONE),
      ...[0.36, 0.48, 0.6].flatMap((y, i) => [box(0, y, 0.14, 0.44 - (i === 0 ? 0.1 : 0), 0.0625, 0.0625, BONE), ...pair(box(0.22 - (i === 0 ? 0.05 : 0), y, 0.03, 0.0625, 0.0625, 0.24, BONE))]), box(0, 0.36, 0.15, 0.0625, 0.3, 0.0625, BONE),
      // Son badge de visiteur, toujours au cou
      box(0.1, 0.42, 0.2, 0.14, 0.1, 0.04, 0xd8433f), box(0.1, 0.43, 0.23, 0.1, 0.05, 0.03, WHITE),
    ],
  },
  head: {
    pivot: [0, 0.74, 0],
    model: [
      round(0, 0.08, 0, 0.7, 0.52, 0.6, BONE), round(0, 0, 0.12, 0.42, 0.2, 0.4, BONE),
      ...pair(ball(0.16, 0.24, 0.29, 0.2, 0.2, 0.14, HOLLOW), cone(0.24, 0.5, -0.02, 0.2, 0.2, 0.12, BONE)), box(0, 0.17, 0.31, 0.08, 0.08, 0.08, HOLLOW),
      box(0, 0.05, 0.33, 0.32, 0.05, 0.04, HOLLOW), ...[-0.1, 0, 0.1].map((x) => box(x, 0.03, 0.34, 0.06, 0.09, 0.04, WHITE)),
      // Une petite toile entre l'oreille et le crâne
      ...[0, 1, 2].map((i) => box(-0.3 + i * 0.06, 0.56 - i * 0.06, 0.04, 0.0625, 0.0625, 0.03, 0xffffff)),
    ],
  },
  armL: { pivot: [0.28, 0.66, 0], model: bone(1, 0.36) },
  armR: { pivot: [-0.28, 0.66, 0], model: bone(-1, 0.36) },
  legL: { pivot: [0.12, 0.2, 0], model: bone(1, 0.14) },
  legR: { pivot: [-0.12, 0.2, 0], model: bone(-1, 0.14) },
};

/** Tenue de travail : la couleur des manches, ce qui se porte au buste, puis sur la tête. */
interface Uniform {
  outfit: number;
  body?: Model;
  head?: Model;
  /** Le costume cache le ventre clair de l'animal. */
  covered?: boolean;
}
const tie = (color: number): Model => [box(0, 0.62, 0.24, 0.3, 0.13, 0.13, WHITE), box(0, 0.3, 0.27, 0.11, 0.38, 0.05, color), box(0, 0.6, 0.29, 0.16, 0.1, 0.06, color)];
const hardHat = (color: number, rim: number): Model => [ball(0, 0.3, 0, 0.7, 0.46, 0.68, color), cyl(0, 0.49, 0.04, 0.8, 0.06, 0.84, rim), box(0, 0.68, 0, 0.13, 0.12, 0.56, rim)];
const apron = (color: number): Model => [box(0, 0.14, 0.25, 0.44, 0.44, 0.06, color), box(0, 0.44, 0.26, 0.55, 0.06, 0.07, color)];
const badge: Model = [box(0.15, 0.5, 0.26, 0.13, 0.1, 0.05, WHITE), box(0.15, 0.52, 0.28, 0.08, 0.04, 0.05, 0x3c78c8)];

const UNIFORMS: Readonly<Record<Industry, Uniform>> = {
  // Sweat à capuche, casque audio sur les oreilles
  tech: { outfit: 0x6366f1, covered: true, body: [round(0, 0.58, -0.14, 0.6, 0.24, 0.3, 0x4f46e5), ...pair(box(0.08, 0.4, 0.27, 0.05, 0.24, 0.05, WHITE)), box(0, 0.2, 0.26, 0.34, 0.14, 0.06, 0x4f46e5)], head: [box(0, 0.62, 0, 0.72, 0.09, 0.13, 0x23262f), ...pair(round(0.39, 0.18, 0, 0.13, 0.32, 0.3, 0x23262f), box(0.44, 0.28, 0, 0.06, 0.13, 0.13, 0x7ee787, { glow: 'light' }))] },
  // Gilet orange et oreillette
  telecom: { outfit: 0xf97316, covered: true, body: [...pair(box(0.17, 0.16, 0.25, 0.08, 0.5, 0.05, 0xfff1c4)), ...badge], head: [...hardHat(WHITE, 0xf97316), box(0.38, 0.16, 0.1, 0.07, 0.13, 0.3, 0x23262f), ball(0.28, 0.1, 0.3, 0.1, 0.1, 0.1, 0x23262f)] },
  // Costume sombre, cravate et lunettes
  finance: { outfit: 0x26304a, covered: true, body: [...tie(0xb8433f), ...pair(box(0.13, 0.36, 0.25, 0.09, 0.32, 0.05, 0x1c2438, { turn: [0, 0, 0.3] })), box(0.2, 0.46, 0.26, 0.11, 0.06, 0.05, WHITE)], head: [...pair(box(0.16, 0.41, 0.34, 0.27, 0.04, 0.03, 0x32313f), box(0.16, 0.18, 0.34, 0.27, 0.04, 0.03, 0x32313f), box(0.29, 0.2, 0.34, 0.04, 0.24, 0.03, 0x32313f)), box(0, 0.32, 0.35, 0.07, 0.04, 0.03, 0x32313f)] },
  // Blouse, stéthoscope et calot
  health: { outfit: 0xf7fbfc, covered: true, body: [...pair(box(0.13, 0.42, 0.25, 0.05, 0.26, 0.05, 0x37414f)), box(0, 0.38, 0.27, 0.28, 0.05, 0.05, 0x37414f), ball(0.04, 0.24, 0.28, 0.13, 0.13, 0.06, 0xc3c9d0)], head: [cyl(0, 0.5, 0, 0.58, 0.2, 0.56, WHITE), box(0, 0.54, 0.29, 0.16, 0.06, 0.04, 0xd8433f), box(0, 0.49, 0.29, 0.06, 0.16, 0.05, 0xd8433f)] },
  // Bleu de travail, casque vert
  energy: { outfit: 0x3f7f4a, covered: true, body: [...pair(box(0.16, 0.42, 0.24, 0.08, 0.28, 0.06, 0x2f5f38)), box(0, 0.24, 0.26, 0.17, 0.2, 0.05, 0xffc531, { turn: [0, 0, 0.4] })], head: hardHat(0x7ac25a, 0x4d9f4a) },
  // Salopette et masque de soudeur relevé
  factory: { outfit: 0x4478a8, covered: true, body: [box(0, 0.18, 0.25, 0.4, 0.3, 0.06, 0x35618c), ...pair(box(0.15, 0.44, 0.25, 0.08, 0.24, 0.05, 0x35618c), box(0.15, 0.44, 0.27, 0.06, 0.06, 0.05, 0xf2c14e))], head: [cyl(0, 0.44, 0, 0.8, 0.09, 0.72, 0x32313f), box(0, 0.5, 0.26, 0.56, 0.36, 0.17, 0x59626f, { turn: [-0.5, 0, 0] }), box(0, 0.62, 0.36, 0.36, 0.11, 0.09, 0x7ac25a, { turn: [-0.5, 0, 0], glow: 'light' })] },
  // Combinaison d'astronaute, casque ouvert
  aerospace: { outfit: 0xf4f5f6, covered: true, body: [box(0, 0.32, 0.25, 0.34, 0.24, 0.1, 0xc3c9d0), ...[0xd8433f, 0x7ee787, 0x79c0ff].map((c, i) => box(-0.1 + i * 0.1, 0.42, 0.31, 0.06, 0.06, 0.04, c, { glow: 'light' })), box(0, 0.16, -0.34, 0.5, 0.52, 0.2, 0xdfe5ea), cyl(0, 0.66, 0, 0.74, 0.12, 0.66, 0x2f6fd8)], head: [round(0, -0.02, -0.16, 0.9, 0.8, 0.5, 0xf4f5f6), ...pair(box(0.41, 0.02, 0.1, 0.09, 0.62, 0.28, 0xf4f5f6)), box(0, 0.62, 0.1, 0.8, 0.1, 0.3, 0xf4f5f6), box(0.42, 0.36, -0.05, 0.13, 0.17, 0.17, 0x2f6fd8)] },
  // Mètre de couturière au cou, nœud dans les cheveux
  retail: { outfit: 0xe0527a, body: [...pair(box(0.15, 0.32, 0.25, 0.07, 0.34, 0.05, 0xffc531)), box(0, 0.64, 0.2, 0.4, 0.07, 0.15, 0xffc531), ...badge], head: [...pair(cone(0.25, 0.6, 0.1, 0.2, 0.26, 0.16, 0x8b5cf6, { turn: [0, 0, 1.2] })), ball(0.12, 0.6, 0.1, 0.16, 0.16, 0.16, 0x7c3aed)] },
  // Toque et tablier
  food: { outfit: 0xfafafa, body: [...apron(0xd8433f), box(0, 0.62, 0.22, 0.34, 0.1, 0.12, 0xd8433f)], head: [cyl(0, 0.52, 0, 0.52, 0.26, 0.52, WHITE), round(0, 0.74, 0, 0.76, 0.36, 0.74, WHITE)] },
  // Béret, écharpe et appareil photo
  media: { outfit: 0x2b2733, covered: true, body: [round(0, 0.62, 0.02, 0.62, 0.14, 0.54, 0xffc531), box(0, 0.28, 0.29, 0.3, 0.2, 0.1, 0x59626f), ball(0, 0.31, 0.35, 0.15, 0.15, 0.1, 0x9fdcf0)], head: [cyl(0.05, 0.54, 0, 0.8, 0.15, 0.74, 0xc0265a), cyl(0.05, 0.68, 0, 0.07, 0.09, 0.07, 0xc0265a)] },
  // Toge et mortier
  education: { outfit: 0x7a2e3a, covered: true, body: [box(0, 0.58, 0.23, 0.3, 0.13, 0.1, WHITE), ...pair(box(0.1, 0.2, 0.26, 0.09, 0.42, 0.05, 0xf2c14e))], head: [cyl(0, 0.52, 0, 0.5, 0.13, 0.5, 0x2b2733), box(0, 0.64, 0, 0.78, 0.07, 0.78, 0x2b2733, { turn: [0, Math.PI / 4, 0] }), box(0.36, 0.42, 0.16, 0.05, 0.24, 0.05, 0xf2c14e), ball(0.36, 0.36, 0.16, 0.1, 0.12, 0.1, 0xf2c14e)] },
  // Écharpe tricolore des élus
  public: { outfit: 0x35405a, covered: true, body: [...[0x1f3fa0, WHITE, 0xe1252f].map((c, i) => box(-0.07 + i * 0.07, 0.36, 0.26, 0.07, 0.7, 0.05, c, { turn: [0, 0, 0.62] })), box(0, 0.64, 0.23, 0.26, 0.09, 0.1, WHITE)] },
  // Gilet jaune et casque de chantier
  construction: { outfit: 0xd9e021, covered: true, body: [...pair(box(0.17, 0.14, 0.25, 0.08, 0.52, 0.05, 0xf4f5f6)), box(0, 0.26, 0.25, 0.5, 0.07, 0.06, 0xf4f5f6)], head: hardHat(0xffc531, 0xf2a900) },
  // Uniforme et casquette de chef de gare
  transport: { outfit: 0x24487f, covered: true, body: [...tie(0xf2b632), ...pair(box(0.13, 0.2, 0.26, 0.06, 0.06, 0.05, 0xf2c14e), box(0.13, 0.34, 0.26, 0.06, 0.06, 0.05, 0xf2c14e))], head: [cyl(0, 0.5, 0, 0.62, 0.17, 0.62, 0x24487f), cyl(0, 0.64, 0, 0.72, 0.07, 0.72, 0x1b3866), box(0, 0.49, 0.34, 0.42, 0.05, 0.22, 0x23262f), box(0, 0.58, 0.32, 0.15, 0.1, 0.05, 0xf2c14e)] },
};

/** Petit habitant debout, à grosse tête. `industry` : sa tenue de travail. */
export function critter(species: Species, industry: Industry | null = null): Rig {
  if (species === 'mochi') return MOCHI;
  if (species === 'skeleton') return SKELETON;
  const look = LOOKS[species];
  const uniform = industry && UNIFORMS[industry];
  const { fur } = look;
  const outfit = uniform?.outfit ?? look.outfit;
  const belly = uniform?.covered ? uniform.outfit : look.belly;
  const extras = [...(look.extras ?? []), ...(uniform?.body ?? [])];
  const head = [...(look.head ?? []), ...(uniform?.head ?? [])];
  const eyes = species === 'frog'
    ? pair(...eye(0.2, 0.5, 0.19, 0.12))
    : pair(...eye(0.16, 0.24, species === 'owl' || species === 'penguin' ? 0.32 : 0.3, 0.12));
  const sleeve = outfit ?? fur;
  return {
    body: { pivot: [0, 0, 0], model: [round(0, 0.12, 0, 0.62, 0.68, 0.52, outfit ?? fur), ball(0, 0.16, 0.12, 0.46, 0.5, 0.36, belly), ...extras] },
    head: { pivot: [0, 0.74, 0], model: [round(0, 0, 0, 0.74, 0.62, 0.64, fur), ...head, ...eyes] },
    armL: { pivot: [0.32, 0.64, 0], model: [round(0.03, -0.34, 0, 0.17, 0.38, 0.2, sleeve), ball(0.04, -0.38, 0, 0.16, 0.14, 0.17, fur)] },
    armR: { pivot: [-0.32, 0.64, 0], model: [round(-0.03, -0.34, 0, 0.17, 0.38, 0.2, sleeve), ball(-0.04, -0.38, 0, 0.16, 0.14, 0.17, fur)] },
    legL: { pivot: [0.15, 0.2, 0], model: [round(0, -0.2, 0.03, 0.22, 0.24, 0.3, species === 'pigeon' || species === 'penguin' ? 0xf5a12d : fur)] },
    legR: { pivot: [-0.15, 0.2, 0], model: [round(0, -0.2, 0.03, 0.22, 0.24, 0.3, species === 'pigeon' || species === 'penguin' ? 0xf5a12d : fur)] },
  };
}

export const DUCKLING: Rig = {
  body: { pivot: [0, 0, 0], model: [round(0, 0.08, -0.02, 0.34, 0.28, 0.44, 0xffd84d), cone(0, 0.22, -0.26, 0.14, 0.16, 0.14, 0xffc928, { turn: [-1, 0, 0]})] },
  wingL: { pivot: [0.16, 0.3, 0], model: [box(0.04, -0.2, -0.03, 0.0625, 0.2, 0.32, 0xffc928), box(0.04, -0.32, -0.06, 0.0625, 0.13, 0.2, 0xf2b01e)] },
  wingR: { pivot: [-0.16, 0.3, 0], model: [box(-0.04, -0.2, -0.03, 0.0625, 0.2, 0.32, 0xffc928), box(-0.04, -0.32, -0.06, 0.0625, 0.13, 0.2, 0xf2b01e)] },
  head: { pivot: [0, 0.32, 0.12], model: [ball(0, 0, 0.02, 0.28, 0.27, 0.28, 0xffe066), box(0, 0.08, 0.18, 0.12, 0.06, 0.12, 0xff8f2e), ...pair(ball(0.1, 0.14, 0.11, 0.055, 0.065, 0.05, INK))] },
  legL: { pivot: [0.08, 0.12, 0], model: [box(0, -0.12, 0.03, 0.08, 0.12, 0.12, 0xff8f2e)] },
  legR: { pivot: [-0.08, 0.12, 0], model: [box(0, -0.12, 0.03, 0.08, 0.12, 0.12, 0xff8f2e)] },
};

/** Une grappe à croquer : celles-ci sont bien mûres, quoi qu'en dise la fable. */
export const GRAPES: Model = [
  ...[[0, 0.3, 0], [0.15, 0.3, 0.06], [-0.15, 0.3, 0.04], [0.06, 0.32, -0.15], [0.02, 0.28, 0.17], [0.1, 0.14, 0.08], [-0.09, 0.14, 0.07], [0, 0.15, -0.1], [0, 0, 0.02]].map(([x, y, z], i) => ball(x, y, z, 0.2, 0.2, 0.2, i % 3 ? 0x7d4fb3 : 0x9a6fd0)),
  cyl(0, 0.48, 0, 0.06, 0.14, 0.06, 0x6b4a2a),
  ball(0.13, 0.52, 0, 0.26, 0.07, 0.17, 0x6fae3d, { turn: [0, 0, 0.3] }),
];

import { ball, box, mix, pair, pick, place, round, type Model, type Prim } from '../core/model';

/** Façade vers +z, centrée sur l'origine, dimensions multiples de 0,25 m. */
export interface Building {
  model: Model;
  /** Même clé, même volume. */
  key: string;
  width: number;
  depth: number;
  height: number;
  /** Couleur de la porte et de l'enseigne. */
  accent: number;
  /** Bas de l'enseigne et recul de la façade. */
  sign: { y: number; z: number; width: number };
  /** Où flotte la pancarte de l'étape, quand le toit est trop haut pour qu'on la voie de la rue. */
  board?: readonly [number, number, number];
  /** Où poser quelques plantes, sur un toit plat. */
  garden?: readonly [number, number, number];
  /** Emblème posé sur le toit, qui se voit de loin et bouge un peu. */
  emblem?: { model: Model; y: number; z: number; motion: 'bob' | 'sway' | 'spin' };
  /** Distance entre la façade et l'endroit où l'on frappe ; plus loin s'il y a un perron. */
  porch?: number;
  /** Bouche de la cheminée, d'où sort la fumée. */
  chimney?: readonly [number, number, number];
}
/** Jusqu'où descendent les fondations : sur une pente, aucun bâtiment ne flotte. */
const FOUNDATION = 2;
export const footing = (width: number, depth: number, color = 0xa39c90): Prim => box(0, -FOUNDATION, 0, width, FOUNDATION, depth, color);

/** Ouverture d'une porte, sans son cadre. */
const DOOR = { width: 1.5, height: 2.25 };
const DOORSTEP = 0xcfc8ba;
const BRASS = 0xf2c14e;
const METAL = 0x37414f;

interface WindowOptions {
  frame: number;
  light: number;
  width?: number;
  height?: number;
}

/** Fenêtre sur la façade avant ; `place` la tourne vers les autres côtés. */
export function windowAt(x: number, y: number, z: number, { frame, light, width = 1.25, height = 1.5 }: WindowOptions): Prim[] {
  // Toutes les fenêtres dépassent du mur d'un cube, ni plus ni moins.
  const pane = (w: number, h: number, bottom: number, color: number, options = {}) => box(x, bottom, z + 0.0625, w, h, 0.375, color, options);
  return [pane(width + 0.5, height + 0.5, y - 0.25, frame), pane(width, height, y, light, { glow: 'window' })];
}

/** Vitres éclairées, la nuit. */
export const LIGHTS = [0xffd27a, 0xffe0a3, 0xffc861, 0xf7d9b0];

export function facade(width: number, z: number, floors: readonly number[], options: Omit<WindowOptions, 'light'>, rand: () => number, skip?: (x: number, floor: number) => boolean): Prim[] {
  const count = Math.max(1, Math.floor((width - 1) / 2.5));
  const step = Math.round(((width - 1) / count) * 4) / 4;
  return floors.flatMap((y, floor) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step)
    .filter((x) => !skip?.(x, floor))
    .flatMap((x) => windowAt(Math.round(x * 8) / 8, y, z, { ...options, light: pick(LIGHTS, rand()) })));
}

export function allSides(width: number, depth: number, floors: readonly number[], options: Omit<WindowOptions, 'light'>, rand: () => number, groundFree = true): Prim[] {
  return [
    ...facade(width, depth / 2, floors, options, rand, (_, floor) => groundFree && floor === 0),
    ...place(facade(width, depth / 2, floors, options, rand), 0, 0, 0, Math.PI),
    ...place(facade(depth, width / 2, floors, options, rand), 0, 0, 0, Math.PI / 2),
    ...place(facade(depth, width / 2, floors, options, rand), 0, 0, 0, -Math.PI / 2),
  ];
}

/** Embrasure bordée d'un cadre en relief : le battant est en retrait, le seuil devant. Tout tombe juste sur la grille des cubes. */
const doorway = (z: number, width: number, height: number, frame: number, leaf: number): Prim[] => [
  box(0, 0, z, width + 0.5, height + 0.5, 0.5, frame),
  box(0, 0.25, z + 0.125, width, height, 0.25, frame, { cut: true }),
  box(0, 0.25, z - 0.125, width, height, 0.25, leaf),
  // Enterré, pour ne pas flotter sur une pente.
  box(0, -1, z + 0.5, width + 1, 1.25, 0.5, DOORSTEP),
];

/** Porte pleine à petite vitre. `y` : hauteur du perron. */
export function door(z: number, color: number, x = 0, y = 0): Prim[] {
  const { width, height } = DOOR;
  // Le battant est dans le plan du mur.
  const face = z - 0.125;
  return place([
    ...doorway(z, width, height, 0xfaf4e6, color),
    box(0, 1.5, face, 1, 0.75, 0.25, 0xffd98f, { glow: 'window' }),
    box(0, 0.5, face, 1, 0.75, 0.25, mix(color, 0x1f1a24, 0.28)),
    box(0.625, 1.25, z + 0.125, 0.25, 0.25, 0.25, BRASS),
  ], x, y, 0);
}

/** Porte vitrée à deux battants, une barre à chacun, sous une imposte. */
export function lobby(z: number, color: number): Prim[] {
  const face = z - 0.125;
  return [
    ...doorway(z, 3, 2.75, color, METAL),
    ...pair(box(0.75, 0.5, face, 1, 1.75, 0.25, 0xffe0a3, { glow: 'window' }), box(0.375, 1, z + 0.125, 0.25, 0.75, 0.25, BRASS)),
    box(0, 2.5, face, 2.5, 0.25, 0.25, 0xffe0a3, { glow: 'window' }),
  ];
}

export const awning = (width: number, y: number, z: number, color: number): Prim[] => {
  const stripes = Math.floor(width / 0.75);
  return Array.from({ length: stripes }, (_, i) => box((i - (stripes - 1) / 2) * 0.75, y, z + 0.6, 0.75, 0.15, 1.35, i % 2 ? 0xfdf6ea : color, { turn: [0.32, 0, 0] }));
};

export const planter = (x: number, z: number, flower: number): Prim[] => [
  box(x, 0, z, 1, 0.5, 0.5, 0xa5714a),
  round(x, 0.42, z, 0.95, 0.42, 0.5, 0x5f9d43),
  ...[-0.3, 0, 0.3].map((dx) => ball(x + dx, 0.72, z + 0.06, 0.2, 0.18, 0.2, flower)),
];

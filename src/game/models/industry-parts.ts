import { ball, box, cyl, pair, pick, place, type Prim } from '../core/model';
import { LIGHTS, footing, windowAt } from './buildings';

/** Un bâtiment de secteur, reconnaissable de loin. Façade vers +z, dimensions multiples de 0,25 m. */
export interface Draft {
  width: number;
  depth: number;
  /** Haut des murs, là où s'accrochent les toiles d'araignée d'une entreprise silencieuse. */
  walls: number;
  height: number;
  accent: number;
  model: Prim[];
  sign: { y: number; width: number; out?: number };
  /** Emplacement de la pancarte : au-dessus du toit par défaut. */
  board?: readonly [number, number, number];
  chimney?: readonly [number, number, number];
}

export interface Look {
  /** Étages de plus pour une entreprise qui a plusieurs candidatures. */
  extra: number;
  /** Variante de teinte, de 0 à 2. */
  tint: number;
  rand: () => number;
}

export const GREY = 0xb8b1a4;
export const DARK = 0x32313f;
export const STEEL = 0x7f8792;
export const WHITE = 0xffffff;
export const SOLAR = 0x24457f;

export const base = (w: number, d: number, color = GREY): Prim[] => [footing(w + 0.5, d + 0.5), box(0, 0, 0, w + 0.5, 0.25, d + 0.5, color)];
export const roof = (w: number, d: number, y: number, trim: number, floor = 0x9a958c): Prim[] => [box(0, y, 0, w + 0.5, 0.5, d + 0.5, trim), box(0, y + 0.3, 0, w - 0.5, 0.25, d - 0.5, floor)];
/** Étages vitrés d'un bout à l'autre, coupés de montants. */
export function bands(w: number, d: number, floors: readonly number[], frame: number, rand: () => number, glass?: number): Prim[] {
  return floors.flatMap((y) => [
    box(0, y - 0.25, 0, w + 0.5, 2.25, d + 0.5, frame),
    box(0, y, 0, w + 0.5, 1.75, d + 0.5, glass ?? pick(LIGHTS, rand()), { glow: 'window' }),
    ...Array.from({ length: Math.floor(w / 2.5) - 1 }, (_, i) => -w / 2 + 2.5 * (i + 1)).flatMap((x) => [1, -1].map((s) => box(x, y - 0.25, (s * d) / 2, 0.25, 2.25, 0.5, frame))),
    ...Array.from({ length: Math.floor(d / 2.5) - 1 }, (_, i) => -d / 2 + 2.5 * (i + 1)).flatMap((z) => [1, -1].map((s) => box((s * w) / 2, y - 0.25, z, 0.5, 2.25, 0.25, frame))),
  ]);
}
export const storeys = (count: number, from = 1): number[] => Array.from({ length: count }, (_, i) => i * 3 + from);
export const shopfront = (w: number, front: number, frame: number, height = 2): Prim[] => pair(...windowAt(w / 2 - 2, 0.75, front, { frame, open: true, light: LIGHTS[0], width: 2.25, height }));
/** Porte vitrée à deux battants. */
export const lobby = (front: number, color: number): Prim[] => [
  box(0, 0, front - 0.1, 3.5, 3.25, 0.5, color), ...pair(box(0.75, 0, front, 1.25, 2.75, 0.5, 0xffe0a3, { glow: 'window' })), ...pair(box(0.25, 1, front + 0.25, 0.25, 0.75, 0.25, 0xf2c14e)), box(0, 0, front + 0.75, 2.5, 0.08, 1.1, 0x37414f),
];
export const dish = (x: number, y: number, z: number, size: number, turn: number): Prim[] => [
  cyl(x, y, z, 0.25, 1.25, 0.25, STEEL), ...place([cyl(0, 0, 0, size, 0.5, size, 0xf4f5f6, { turn: [1.05, 0, 0] }), cyl(0, 0.3, 0.3, size * 0.6, 0.5, size * 0.6, 0xc9ced4, { turn: [1.05, 0, 0] }), ball(0, 0.75, 0.75, 0.4, 0.4, 0.4, 0xd8433f)], x, y + 0.9, z, turn),
];
export const panel = (x: number, y: number, z: number): Prim[] => [box(x, y, z, 2, 0.2, 1.4, SOLAR, { turn: [0.5, 0, 0] }), box(x, y - 0.35, z - 0.4, 0.2, 0.7, 0.2, STEEL)];

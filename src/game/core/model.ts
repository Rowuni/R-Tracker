/** Un objet du jeu est une liste de formes simples, découpées en cubes au moment de les dessiner. */

export type Vec3 = readonly [number, number, number];

/** window : vitre, éclairée la nuit. light : brille toujours (écran, lampe). */
export type Glow = 'window' | 'light';
export type Kind = 'box' | 'ball' | 'round' | 'cyl' | 'prism';

export interface PrimOptions {
  /** Rotation en radians autour du centre de la forme. */
  turn?: Vec3;
  /** Cylindre : rayon du haut par rapport au bas (0 : cône). */
  taper?: number;
  glow?: Glow;
  /** Creuse au lieu de remplir : une embrasure dans un mur. */
  cut?: boolean;
}

export interface Prim extends PrimOptions {
  kind: Kind;
  at: Vec3;
  size: Vec3;
  color: number;
  yaw?: number;
}

export type Model = readonly Prim[];

/** y est toujours le bas de la forme, x et z son centre. */
type Maker = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, options?: PrimOptions) => Prim;

const maker = (kind: Kind): Maker => (x, y, z, w, h, d, color, options) => ({ kind, at: [x, y + h / 2, z], size: [w, h, d], color, ...options });

export const box = maker('box');
export const ball = maker('ball');
/** Cube aux angles arrondis : corps d'animaux, buissons. */
export const round = maker('round');
export const cyl = maker('cyl');
/** Toit à deux pentes, faîte le long de x. */
export const prism = maker('prism');
export const cone: Maker = (x, y, z, w, h, d, color, options) => cyl(x, y, z, w, h, d, color, { taper: 0, ...options });

/** Déplace et tourne un modèle entier autour de l'axe vertical. */
export function place(model: Model, x: number, y: number, z: number, yaw = 0): Prim[] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return model.map((p) => ({
    ...p,
    at: [x + p.at[0] * cos + p.at[2] * sin, y + p.at[1], z - p.at[0] * sin + p.at[2] * cos],
    yaw: (p.yaw ?? 0) + yaw,
  }));
}

/** La forme et son reflet de l'autre côté de x = 0. */
export function pair(...prims: Prim[]): Prim[] {
  return prims.flatMap((p) => [p, {
    ...p,
    at: [-p.at[0], p.at[1], p.at[2]] as Vec3,
    turn: p.turn && ([p.turn[0], -p.turn[1], -p.turn[2]] as Vec3),
  }]);
}

/** Bruit déterministe entre 0 et 1 : le même décor à chaque partie. */
export function hash(x: number, y = 0, z = 0): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const pick = <T>(items: readonly T[], r: number): T => items[Math.min(items.length - 1, Math.floor(r * items.length))];

export function mix(a: number, b: number, t: number): number {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return channel(16) | channel(8) | channel(0);
}

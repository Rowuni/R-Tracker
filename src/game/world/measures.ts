/** Mesures communes à toute la ville, en mètres : x vers l'est, z vers le sud, la mer au sud. */
export const PLAZA = 20;
export const ROAD = 7;
export const SIDEWALK = 3;
/** Axe des rues qui bordent la place. */
export const RING = PLAZA + ROAD / 2;
/** Largeur d'un terrain, voisin compris. */
export const SLOT = 14.5;
/** Du milieu de la chaussée au bord du trottoir. */
export const KERB = ROAD / 2 + SIDEWALK;
/** Distance entre l'axe d'une rue et les façades. */
export const FRONT = KERB + 1;
/** Rue qui longe la mer. */
export const BOULEVARD = 62;
/** Demi-largeur du centre ancien. */
export const CENTER = 96;

export interface Point {
  x: number;
  z: number;
}

export interface Rect extends Point {
  w: number;
  d: number;
}

export const within = (r: Rect, x: number, z: number, margin = 0): boolean => Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin;

export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Point à atteindre depuis une façade. */
export function doorstep(x: number, z: number, yaw: number, distance = 1.6): Point {
  return { x: x + Math.sin(yaw) * distance, z: z + Math.cos(yaw) * distance };
}

/** Distance d'un point à un segment, et où il s'y projette, de 0 à 1. */
export function toSegment({ x, z }: Point, a: Point, b: Point): { distance: number; t: number } {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return { t, distance: Math.hypot(a.x + dx * t - x, a.z + dz * t - z) };
}

/** Prises de vue : ce que la caméra regarde, d'où, et avec quelle focale. */

export interface Shot {
  x: number;
  y: number;
  z: number;
  /** 0 : caméra au sud du sujet, tournée vers le nord. */
  yaw: number;
  /** Positif : vue d'en haut. */
  pitch: number;
  /** Hauteur de décor visible au niveau du sujet, en mètres. */
  height: number;
  /** Angle vertical, en degrés. Très petit et de très loin : la perspective disparaît, comme en vue isométrique. */
  fov: number;
}

/** Rectangle du décor où s'affiche une page. */
export interface Surface {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  /** Direction vers laquelle la surface est tournée. */
  yaw: number;
}

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const RAD = Math.PI / 180;
export const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const distanceOf = ({ height, fov }: Pick<Shot, 'height' | 'fov'>): number => height / 2 / Math.tan((fov * RAD) / 2);
export const heightAt = (distance: number, fov: number): number => 2 * distance * Math.tan((fov * RAD) / 2);

export function positionOf(shot: Shot): [number, number, number] {
  const d = distanceOf(shot);
  const flat = Math.cos(shot.pitch) * d;
  return [shot.x + Math.sin(shot.yaw) * flat, shot.y + Math.sin(shot.pitch) * d, shot.z + Math.cos(shot.yaw) * flat];
}

export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));

/** Passe d'une vue à l'autre ; tailles et focales changent par proportions, sans à-coup. */
export function blend(a: Shot, b: Shot, t: number): Shot {
  const mix = (from: number, to: number) => from + (to - from) * t;
  const scale = (from: number, to: number) => from * (to / from) ** t;
  return {
    x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z),
    yaw: a.yaw + turnBetween(a.yaw, b.yaw) * t, pitch: mix(a.pitch, b.pitch), height: scale(a.height, b.height), fov: scale(a.fov, b.fov),
  };
}

const FILL = { x: 0.9, y: 0.9 };

/** Se place bien en face d'une surface, qui remplit presque l'écran. */
export function facing(surface: Surface, aspect: number, fov: number): Shot {
  const { x, y, z, width, height, yaw } = surface;
  return { x, y, z, yaw, pitch: 0, fov, height: Math.max(height / FILL.y, width / FILL.x / aspect) };
}

/** Où tombe cette surface à l'écran, vue par `facing`. */
export function screenRect({ width, height }: Pick<Surface, 'width' | 'height'>, view: number, screen: { width: number; height: number }): ScreenRect {
  const scale = screen.height / view;
  const [w, h] = [width * scale, height * scale];
  return { left: (screen.width - w) / 2, top: (screen.height - h) / 2, width: w, height: h };
}

/** En dessous, une page de R-Tracker se lit mal : on prend le carnet, qui suit la forme de la fenêtre. */
export const readable = ({ width, height }: ScreenRect): boolean => width >= 760 && height >= 460;

/** Décale la vue pour laisser une part de l'écran à un panneau : à droite, ou en bas si l'écran est étroit. */
export function aside(shot: Shot, aspect: number): Shot {
  if (aspect < 1) return { ...shot, y: shot.y - shot.height * 0.27, height: shot.height * 1.25 };
  const shift = shot.height * aspect * 0.17;
  return { ...shot, x: shot.x + Math.cos(shot.yaw) * shift, z: shot.z - Math.sin(shot.yaw) * shift };
}

const QUARTER = Math.PI / 2;
/** Coin de vue isométrique le plus proche. */
export const nearestCorner = (yaw: number): number => Math.round((yaw - QUARTER / 2) / QUARTER) * QUARTER + QUARTER / 2;
/** Élévation d'une vraie vue isométrique : les trois axes ont la même longueur à l'écran. */
export const ISO_PITCH = Math.atan(Math.SQRT1_2);
export const ISO_FOV = 6;

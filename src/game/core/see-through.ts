import type { Box } from './colliders';

type Vec = readonly [number, number, number];

/** Quelque chose d'assez grand pour cacher le renard. */
export interface Screen {
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** Direction de sa façade ; tourné, il ne cache que ce qui est vraiment derrière lui. */
  yaw?: number;
  bottom: number;
  top: number;
  /** Ses volumes, un par un : perché sur un toit, le renard n'est caché que par ce qui dépasse. */
  parts?: readonly Box[];
  /** Montre l'objet plus ou moins : 1, plein ; vers 0, transparent. `order` : rang de dessin, du plus loin au plus proche. */
  show: (opacity: number, order: number) => void;
}

/** Ce qui reste visible d'un objet effacé. */
const FAINT = 0.16;
/** Caméra à l'intérieur : ses murs voileraient toute l'image. */
const INSIDE = 0.02;
const SPEED = 7;
/** Le renard et un peu de ce qui l'entoure doivent se voir. */
const AROUND: readonly Vec[] = [[0, 0.2, 0], [0, 1.1, 0], [0.9, 0.7, 0], [-0.9, 0.7, 0], [0, 0.7, 0.9], [0, 0.7, -0.9]];

/** Vrai si le segment traverse la boîte. */
export function crosses({ x, z, hx, hz, yaw = 0, bottom, top }: Omit<Screen, 'show'>, a: Vec, b: Vec): boolean {
  let [near, far] = [0, 1];
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const across = (p: Vec) => (p[0] - x) * cos - (p[2] - z) * sin;
  const along = (p: Vec) => (p[0] - x) * sin + (p[2] - z) * cos;
  const slabs = [[across(a), across(b), -hx, hx], [a[1], b[1], bottom, top], [along(a), along(b), -hz, hz]];
  for (const [from, to, min, max] of slabs) {
    const delta = to - from;
    if (Math.abs(delta) < 1e-9) {
      if (from < min || from > max) return false;
      continue;
    }
    const [t1, t2] = [(min - from) / delta, (max - from) / delta];
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
    if (near > far) return false;
  }
  return true;
}

/** Vrai si le renard est au-dessus de cet objet, sur un toit ou en vol. */
const perched = ({ x, z, hx, hz, yaw = 0, bottom }: Screen, [px, py, pz]: Vec): boolean => {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return py > bottom + 1.5 && Math.abs((px - x) * cos - (pz - z) * sin) < hx + 0.5 && Math.abs((px - x) * sin + (pz - z) * cos) < hz + 0.5;
};
/** Vrai si un de ses volumes passe devant le renard ; un peu sous le sommet, pour ne pas compter le toit sous ses pattes. */
const hides = (parts: readonly Box[], camera: Vec, [x, y, z]: Vec): boolean =>
  parts.some((box) => crosses({ x: box.x, z: box.z, hx: box.hx, hz: box.hz, yaw: Math.atan2(box.sin, box.cos), bottom: -Infinity, top: box.top - 0.2 }, camera, [x, y + 0.8, z]));

/** Efface en douceur, et en entier, les bâtiments et les arbres placés entre la caméra et le renard. */
export class SeeThrough {
  private readonly screens = new Map<Screen, { opacity: number; order: number }>();

  add(screen: Screen): Screen {
    this.screens.set(screen, { opacity: 1, order: 0 });
    return screen;
  }

  remove(screen: Screen): void {
    if ((this.screens.get(screen)?.opacity ?? 1) < 1) screen.show(1, 0);
    this.screens.delete(screen);
  }

  /** Quelque chose s'est ajouté à l'objet : on lui redonne sa transparence. */
  refresh(screen: Screen): void {
    const state = this.screens.get(screen);
    if (state && state.opacity < 1) screen.show(state.opacity, state.order);
  }

  update(dt: number, camera: Vec, subject: Vec): void {
    const targets = AROUND.map((d): Vec => [subject[0] + d[0], subject[1] + d[1], subject[2] + d[2]]);
    const faded: { screen: Screen; state: { opacity: number; order: number }; away: number; changed: boolean }[] = [];
    // Le plus loin que la caméra porte jusqu'au renard : au-delà, rien ne peut le cacher.
    const reach = Math.hypot(camera[0] - subject[0], camera[2] - subject[2]) + 2;
    this.screens.forEach((state, screen) => {
      const away = Math.hypot(screen.x - camera[0], screen.z - camera[2]);
      const close = away - screen.hx - screen.hz < reach;
      if (!close && state.opacity === 1) return;
      const inside = close && crosses(screen, camera, camera);
      const hidden = close && (screen.parts && perched(screen, subject) ? hides(screen.parts, camera, subject) : targets.some((target) => crosses(screen, camera, target)));
      const wanted = inside ? INSIDE : hidden ? FAINT : 1;
      const changed = state.opacity !== wanted;
      if (changed) {
        state.opacity += (wanted - state.opacity) * Math.min(1, dt * SPEED);
        if (Math.abs(state.opacity - wanted) < 0.01) state.opacity = wanted;
      }
      if (state.opacity < 1) faded.push({ screen, state, away, changed });
      else if (changed) screen.show(1, 0);
    });
    faded.sort((a, b) => b.away - a.away).forEach(({ screen, state, changed }, order) => {
      if (!changed && state.order === order) return;
      state.order = order;
      screen.show(state.opacity, order);
    });
  }
}

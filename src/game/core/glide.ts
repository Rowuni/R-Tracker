/** Vitesse au sol, en m/s, vers l'est puis vers le sud. */
export interface Drift {
  x: number;
  z: number;
}

/** Sur la glace : on prend de la vitesse peu à peu, et l'on en perd encore plus lentement. */
const [PUSH, COAST] = [1.5, 0.4];
/** On y va un peu plus vite que sur la terre ferme. */
export const SKATE = 1.2;

/** Glisse vers la vitesse voulue ; sans rien demander, on continue sur sa lancée. */
export function glide({ x, z }: Drift, wanted: Drift, dt: number): Drift {
  const pushing = Math.hypot(wanted.x, wanted.z) > 0.05;
  const t = 1 - Math.exp(-dt * (pushing ? PUSH : COAST));
  const next = { x: x + (wanted.x - x) * t, z: z + (wanted.z - z) * t };
  return !pushing && Math.hypot(next.x, next.z) < 0.15 ? { x: 0, z: 0 } : next;
}

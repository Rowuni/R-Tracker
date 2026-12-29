import type { Car } from '../models/cars';

/** Conduite simplifiée : gaz, frein et volant. Rien ici ne connaît la ville ni l'écran. */
export interface Motion {
  heading: number;
  /** Vitesse en m/s, négative en marche arrière. */
  speed: number;
  /** Angle des roues avant, en radians ; positif vers la droite. */
  steer: number;
}

export interface Controls {
  /** De -1 (frein, puis marche arrière) à 1. */
  gas: number;
  /** De -1 (gauche) à 1 (droite). */
  turn: number;
}

const BRAKE = 26;
const DRAG = 4.5;
const REVERSE = 6;
/** Braquage à l'arrêt, puis à pleine vitesse. */
const [WIDE, TIGHT] = [0.62, 0.1];

export function drive({ heading, speed, steer }: Motion, { gas, turn }: Controls, { top, push, axle }: Pick<Car, 'top' | 'push' | 'axle'>, dt: number): Motion {
  let next = speed;
  if (gas > 0) next += (speed < 0 ? BRAKE : push * (1 - speed / top) * 1.3) * gas * dt;
  else if (gas < 0) next = speed > 0 ? Math.max(0, speed + BRAKE * gas * dt) : Math.max(-REVERSE, speed + 7 * gas * dt);
  else next = Math.sign(speed) * Math.max(0, Math.abs(speed) - DRAG * dt);
  next = Math.min(top, next);
  const limit = TIGHT + (WIDE - TIGHT) / (1 + (Math.abs(next) / 9) ** 1.6);
  const wheels = steer + (turn * limit - steer) * Math.min(1, dt * 7);
  return { speed: next, steer: wheels, heading: heading - (next / (axle.front - axle.rear)) * Math.tan(wheels) * dt };
}

/** Cercles qui couvrent la voiture, de l'arrière à l'avant. */
export function carBody({ width, length }: Pick<Car, 'width' | 'length'>): { ahead: number; radius: number }[] {
  const radius = width / 2;
  const reach = length / 2 - radius;
  return [-reach, 0, reach].map((ahead) => ({ ahead, radius }));
}

export const kmh = (speed: number): number => Math.round(Math.abs(speed) * 3.6);

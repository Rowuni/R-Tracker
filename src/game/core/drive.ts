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
/** L'élan baisse en approchant de la pointe, sans s'annuler avant : elle s'atteint vraiment. */
const OVER = 1.06;
/** Braquage à l'arrêt, puis à pleine vitesse. */
const [WIDE, TIGHT] = [0.62, 0.1];

export function drive({ heading, speed, steer }: Motion, { gas, turn }: Controls, { top, push, axle }: Pick<Car, 'top' | 'push' | 'axle'>, dt: number): Motion {
  let next = speed;
  if (gas > 0) next += (speed < 0 ? BRAKE : push * Math.max(0, 1 - speed / (top * OVER)) * 1.3) * gas * dt;
  else if (gas < 0) next = speed > 0 ? Math.max(0, speed + BRAKE * gas * dt) : Math.max(-REVERSE, speed + 7 * gas * dt);
  else next = Math.sign(speed) * Math.max(0, Math.abs(speed) - DRAG * dt);
  next = Math.min(top, next);
  const limit = TIGHT + (WIDE - TIGHT) / (1 + (Math.abs(next) / 9) ** 1.6);
  const wheels = steer + (turn * limit - steer) * Math.min(1, dt * 7);
  return { speed: next, steer: wheels, heading: heading - (next / (axle.front - axle.rear)) * Math.tan(wheels) * dt };
}

/** Réserve du turbo. */
export interface Turbo {
  /** De 0 à 1. */
  charge: number;
  on: boolean;
  /** Vidé : il ne repart qu'une fois assez rechargé. */
  spent: boolean;
}
export const FULL: Turbo = { charge: 1, on: false, spent: false };
/** Secondes de poussée d'une réserve pleine, puis pour la remplir. */
export const [BOOST, REFILL] = [7, 14];
/** Part de la réserve à retrouver avant de repartir. */
const RESTART = 0.35;
/** Ce que le turbo ajoute à la vitesse de pointe et à l'accélération. */
export const SURGE = { top: 1.3, push: 1.7 } as const;

export function turbo({ charge, spent }: Turbo, wanted: boolean, dt: number): Turbo {
  const locked = spent && charge < RESTART;
  const on = wanted && !locked && charge > 0;
  const next = Math.min(1, Math.max(0, charge + (on ? -dt / BOOST : dt / REFILL)));
  return { charge: next, on: on && next > 0, spent: next === 0 || locked };
}

/** Cercles qui couvrent la voiture, de l'arrière à l'avant. */
export function carBody({ width, length }: Pick<Car, 'width' | 'length'>): { ahead: number; radius: number }[] {
  const radius = width / 2;
  const reach = length / 2 - radius;
  return [-reach, 0, reach].map((ahead) => ({ ahead, radius }));
}

/** Vitesse de pointe d'un vélo, en m/s : 35 km/h à plat, 30 en montée, 40 en descente. `grade` : pente, positive si l'on monte. */
export function bikeTop(grade: number): number {
  const effort = Math.sign(grade) * Math.min(1, Math.max(0, (Math.abs(grade) - 0.015) / 0.035));
  return (35 - effort * 5) / 3.6;
}

export const kmh = (speed: number): number => Math.round(Math.abs(speed) * 3.6);

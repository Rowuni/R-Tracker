/** Vol de la casquette à hélice : on monte, on plane à la même hauteur, ou l'on redescend se poser. */

export interface Flight {
  y: number;
  /** Vitesse verticale, en m/s. */
  speed: number;
}

/** Vitesses de vol, en m/s : tranquille, puis à fond. */
export const [FLOAT, DASH] = [9, 16];
const [CLIMB, SINK] = [8, 9];
/** Assez haut pour passer au-dessus des plus hautes montagnes. */
export const CEILING = 60;
/** En vol, le ventre ne frôle pas les pavés. */
const CLEARANCE = 0.7;

/**
 * Une image de vol. `climb` : 1 monte, -1 descend, 0 garde la hauteur. `floor` : ce qui porte, sol ou toit ; `water` :
 * le niveau de l'eau. `landed` : les pattes touchent, ou le renard tombe à l'eau.
 */
export function fly({ y, speed }: Flight, climb: number, floor: number, water: number, dt: number): Flight & { landed: boolean } {
  const wanted = climb > 0 ? CLIMB : climb < 0 ? -SINK : 0;
  let next = speed + (wanted - speed) * Math.min(1, dt * 6);
  let to = y + next * dt;
  if (climb < 0) {
    const landed = to <= floor || (floor < water && to <= water);
    return { y: Math.max(to, floor), speed: landed ? 0 : next, landed };
  }
  // Une colline se survole : le sol qui monte soulève le renard, sans à-coup.
  const least = Math.max(floor, water) + CLEARANCE;
  if (to < least) to = Math.max(floor, to + (least - to) * Math.min(1, dt * 9));
  if (to > CEILING) [to, next] = [CEILING, 0];
  return { y: to, speed: next, landed: false };
}

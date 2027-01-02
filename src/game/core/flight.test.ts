import { describe, expect, it } from 'vitest';
import { CEILING, fly, type Flight } from './flight';

const WATER = -0.9;
/** Vole pendant tant de secondes, à soixante images par seconde. */
function during(seconds: number, start: Flight, climb: number, floor = 0): Flight & { landed: boolean } {
  let state = { ...start, landed: false };
  for (let t = 0; t < seconds && !state.landed; t += 1 / 60) state = fly(state, climb, floor, WATER, 1 / 60);
  return state;
}

describe('vol à l’hélice', () => {
  it('monte tant que l’on tient la touche, puis garde sa hauteur', () => {
    const up = during(2, { y: 1.5, speed: 0 }, 1);
    expect(up.y).toBeGreaterThan(12);
    const still = during(1, up, 0);
    expect(during(20, still, 0).y).toBeCloseTo(still.y, 1);
  });

  it('ne dépasse pas le plafond', () => {
    expect(during(30, { y: 1, speed: 0 }, 1)).toMatchObject({ y: CEILING, landed: false });
  });

  it('se pose sur ce qui porte, et tombe à l’eau au large', () => {
    expect(during(10, { y: 12, speed: 0 }, -1, 7)).toMatchObject({ y: 7, speed: 0, landed: true });
    const wet = during(10, { y: 6, speed: 0 }, -1, -3.6);
    expect(wet.landed).toBe(true);
    expect(wet.y).toBeLessThanOrEqual(WATER);
    expect(wet.y).toBeGreaterThan(WATER - 0.5);
  });

  it('survole une colline ou la mer sans descendre dedans', () => {
    const over = during(2, { y: 3, speed: 0 }, 0, 9);
    expect(over.landed).toBe(false);
    expect(over.y).toBeGreaterThan(9.4);
    expect(during(5, { y: -0.8, speed: 0 }, 0, -3.6).y).toBeGreaterThan(WATER + 0.4);
  });
});

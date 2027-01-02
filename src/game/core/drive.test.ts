import { describe, expect, it } from 'vitest';
import { CAMARO, CARS, RARES } from '../models/cars';
import { BOOST, FULL, REFILL, bikeTop, carBody, drive, kmh, turbo, type Controls, type Motion, type Turbo } from './drive';

const run = (controls: Controls, seconds: number, car = CARS[0], from: Motion = { heading: 0, speed: 0, steer: 0 }): Motion => {
  let motion = from;
  for (let t = 0; t < seconds; t += 1 / 60) motion = drive(motion, controls, car, 1 / 60);
  return motion;
};

describe('conduite', () => {
  it('la Camaro va bien plus vite que les autres', () => {
    const others = CARS.filter((_, i) => i !== CAMARO && !RARES.includes(i)).map((car) => run({ gas: 1, turn: 0 }, 12, car).speed);
    const camaro = run({ gas: 1, turn: 0 }, 12, CARS[CAMARO]).speed;
    expect(camaro).toBeGreaterThan(Math.max(...others) * 1.7);
    expect(kmh(camaro)).toBe(140);
    for (const i of RARES.filter((rare) => rare !== CAMARO)) expect(CARS[i].top).toBeLessThan(CARS[CAMARO].top);
  });

  it('le turbo s’épuise en 5 à 10 secondes, puis attend d’être rechargé', () => {
    const hold = (from: Turbo, wanted: boolean, seconds: number): Turbo => {
      let state = from;
      for (let t = 0; t < seconds; t += 1 / 60) state = turbo(state, wanted, 1 / 60);
      return state;
    };
    expect(BOOST).toBeGreaterThanOrEqual(5);
    expect(BOOST).toBeLessThanOrEqual(10);
    expect(hold(FULL, true, BOOST - 0.5).on).toBe(true);
    const empty = hold(FULL, true, BOOST + 0.1);
    expect(empty).toMatchObject({ on: false, spent: true });
    // Touche gardée enfoncée : il ne repart pas par à-coups.
    expect(hold(empty, true, 1).on).toBe(false);
    expect(hold(empty, false, REFILL)).toEqual(FULL);
    expect(hold(hold(empty, false, REFILL / 2), true, 0.1).on).toBe(true);
    expect(hold(FULL, false, 5)).toEqual(FULL);
  });

  it('un vélo roule à 35 km/h à plat, 30 en montée, 40 en descente', () => {
    expect([0, 0.2, -0.2, 0.01].map((grade) => kmh(bikeTop(grade)))).toEqual([35, 30, 40, 35]);
  });

  it('freine avant de reculer, et s’arrête seule', () => {
    const fast = run({ gas: 1, turn: 0 }, 4);
    expect(run({ gas: -1, turn: 0 }, 0.1, CARS[0], fast).speed).toBeLessThan(fast.speed);
    expect(run({ gas: -1, turn: 0 }, 5).speed).toBeLessThan(0);
    expect(run({ gas: 0, turn: 0 }, 10, CARS[0], fast).speed).toBe(0);
  });

  it('ne tourne qu’en roulant, moins fort à grande vitesse', () => {
    expect(run({ gas: 0, turn: 1 }, 1).heading).toBe(0);
    expect(run({ gas: 1, turn: 1 }, 1).heading).toBeLessThan(0);
    const [slow, fast] = [run({ gas: 0, turn: 1 }, 0.5, CARS[0], { heading: 0, speed: 4, steer: 0 }), run({ gas: 1, turn: 1 }, 0.5, CARS[0], { heading: 0, speed: 16, steer: 0 })];
    expect(Math.abs(fast.steer)).toBeLessThan(Math.abs(slow.steer));
  });

  it('couvre toute la voiture, et affiche des km/h', () => {
    const body = carBody({ width: 2, length: 5 });
    expect([body[0].ahead - body[0].radius, body[2].ahead + body[2].radius]).toEqual([-2.5, 2.5]);
    expect(kmh(-10)).toBe(36);
  });
});

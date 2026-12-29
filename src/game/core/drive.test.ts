import { describe, expect, it } from 'vitest';
import { CAMARO, CARS } from '../models/cars';
import { carBody, drive, kmh, type Controls, type Motion } from './drive';

const run = (controls: Controls, seconds: number, car = CARS[0], from: Motion = { heading: 0, speed: 0, steer: 0 }): Motion => {
  let motion = from;
  for (let t = 0; t < seconds; t += 1 / 60) motion = drive(motion, controls, car, 1 / 60);
  return motion;
};

describe('conduite', () => {
  it('la Camaro va bien plus vite que les autres', () => {
    const others = CARS.filter((_, i) => i !== CAMARO).map((car) => run({ gas: 1, turn: 0 }, 12, car).speed);
    const camaro = run({ gas: 1, turn: 0 }, 12, CARS[CAMARO]).speed;
    expect(camaro).toBeGreaterThan(Math.max(...others) * 1.7);
    expect(camaro).toBeLessThanOrEqual(CARS[CAMARO].top);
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

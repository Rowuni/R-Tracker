import { describe, expect, it } from 'vitest';
import { glide, type Drift } from './glide';

const STILL: Drift = { x: 0, z: 0 };
const during = (from: Drift, wanted: Drift, seconds: number): Drift => {
  let drift = from;
  for (let i = 0; i < seconds * 60; i++) drift = glide(drift, wanted, 1 / 60);
  return drift;
};

describe('glisse sur la glace', () => {
  it('prend de la vitesse peu à peu', () => {
    const [early, late] = [during(STILL, { x: 6, z: 0 }, 0.3), during(STILL, { x: 6, z: 0 }, 3)];
    expect(early.x).toBeGreaterThan(1);
    expect(early.x).toBeLessThan(3);
    expect(late.x).toBeGreaterThan(5.8);
  });

  it('continue sur sa lancée quand on lâche tout, puis s’arrête pour de bon', () => {
    expect(during({ x: 6, z: 0 }, STILL, 1).x).toBeGreaterThan(3.5);
    expect(during({ x: 6, z: 0 }, STILL, 12)).toEqual(STILL);
  });

  it('dérape avant de changer de direction', () => {
    const turned = during({ x: 6, z: 0 }, { x: 0, z: 6 }, 0.3);
    expect(turned.x).toBeGreaterThan(turned.z);
  });
});

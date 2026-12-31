import { describe, expect, it } from 'vitest';
import type { Model } from '../core/model';
import { voxelize } from '../core/voxel';
import { INDUSTRIES } from '../industries';
import { thresholdOf } from './building-finish';
import { door, lobby } from './building-parts';
import { companyBuilding } from './buildings';
import { STALL, STALL_STEP } from './nature';

const BRASS = 0xf2c14e;

/** Couleur et matière du cube qui contient ce point ; `null` s'il est vide. */
function painter(model: Model, voxel: number) {
  const { cells, size, origin, palette } = voxelize(model, voxel);
  return (x: number, y: number, z: number) => {
    const [i, j, k] = [x, y, z].map((v, axis) => Math.floor(v / voxel + 1e-6) - origin[axis]);
    if (i < 0 || j < 0 || k < 0 || i >= size[0] || j >= size[1] || k >= size[2]) return null;
    const cell = cells[i + size[0] * (k + size[2] * j)];
    return cell === 0 ? null : palette[cell - 1];
  };
}
const across = Array.from({ length: 16 }, (_, i) => 0.125 + i * 0.25);
const upward = Array.from({ length: 12 }, (_, i) => 0.125 + i * 0.25);

describe('portes', () => {
  it.each([['pleine', door(4.5, 0x3c78c8)], ['vitrée', lobby(4.5, 0x3c78c8)]])('%s : même chose à gauche et à droite', (_, model) => {
    const at = painter(model, 0.25);
    for (const x of across) {
      for (const y of upward) {
        for (const z of [4.375, 4.625]) {
          const [left, right] = [at(-x, y, z), at(x, y, z)];
          // Une porte à un seul battant n'a de poignée que d'un côté.
          if (right?.color === BRASS && left === null) continue;
          expect(right, `${x} ${y} ${z}`).toEqual(left);
        }
      }
    }
  });

  it('ont leur battant en retrait du cadre', () => {
    const at = painter(door(4.5, 0x3c78c8), 0.25);
    expect(at(0.125, 1.875, 4.375)?.layer).toBe('window');
    expect(at(0.125, 1.875, 4.625)).toBeNull();
    expect(at(0.875, 1.875, 4.625)?.color).toBe(0xfaf4e6);
  });

  it('gardent un montant entre les deux battants vitrés, et deux poignées séparées', () => {
    const at = painter(lobby(4.5, 0x3c78c8), 0.25);
    expect(at(0.125, 1.125, 4.375)?.layer).toBe('solid');
    expect(at(0.875, 1.125, 4.375)?.layer).toBe('window');
    expect(at(0.125, 1.125, 4.625)).toBeNull();
    expect(at(0.375, 1.125, 4.625)?.color).toBe(BRASS);
  });
});

it('mesure la pierre du seuil, pour poser le tapis juste après', () => {
  expect(thresholdOf({ model: door(4.5, 0x3c78c8), depth: 9 })).toBe(0.75);
  for (const industry of [null, ...INDUSTRIES]) {
    for (const seed of [13, 7932, 15851]) {
      const building = companyBuilding({ seed, size: 2, silent: false, district: 'old', industry, brand: null });
      const [at, front] = [painter(building.model, 0.25), building.depth / 2 + thresholdOf(building)];
      // Le trottoir fait trois mètres, à un mètre de la façade : seuil et tapis y tiennent.
      expect(front - building.depth / 2).toBeLessThanOrEqual(1.75);
      for (let x = -1.125; x < 1.25; x += 0.25) for (let ahead = 0.125; ahead < 2; ahead += 0.25) expect(at(x, 0.125, front + ahead), `${industry} ${seed}`).toBeNull();
    }
  }
});

it('donne un appui à la marchande, derrière son étal', () => {
  const at = painter(STALL, 0.125);
  const { z, height } = STALL_STEP;
  for (const x of [-0.2, 0.2]) {
    expect(at(x, height - 0.06, z)).not.toBeNull();
    expect(at(x, height + 0.06, z)).toBeNull();
  }
});

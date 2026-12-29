import { describe, expect, it } from 'vitest';
import { voxelize } from '../core/voxel';
import type { Model } from '../core/model';
import { door, lobby } from './buildings';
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
/** Centres des cubes d'une porte, sur sa largeur puis sa hauteur. */
const across = Array.from({ length: 16 }, (_, i) => 0.125 + i * 0.25);
const upward = Array.from({ length: 12 }, (_, i) => 0.125 + i * 0.25);

describe('portes', () => {
  it.each([['pleine', door(4.5, 0x3c78c8, true)], ['vitrée', lobby(4.5, 0x3c78c8)], ['condamnée', door(4.5, 0x3c78c8, false).filter((p) => !p.turn)]])('%s : même chose à gauche et à droite', (_, model) => {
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
    const at = painter(door(4.5, 0x3c78c8, true), 0.25);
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

it('donne un appui à la marchande, derrière son étal', () => {
  const at = painter(STALL, 0.125);
  const { z, height } = STALL_STEP;
  for (const x of [-0.2, 0.2]) {
    expect(at(x, height - 0.06, z)).not.toBeNull();
    expect(at(x, height + 0.06, z)).toBeNull();
  }
});

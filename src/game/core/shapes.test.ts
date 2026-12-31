import { describe, expect, it } from 'vitest';
import { BODY, Colliders } from './colliders';
import { footingsOf, simplify } from './footing';
import { Kit } from './kit';
import { LAYER_CODES } from './mesh-data';
import { box, cyl, pair, place, type Model } from './model';
import { buildPlain } from './plain';
import { meshVoxels, shellOf, voxelize } from './voxel';

const buildVoxels = (model: Model, voxel: number) => meshVoxels(shellOf(voxelize(model, voxel)), voxel);
const count = (cells: Uint16Array) => cells.reduce((n, cell) => n + (cell === 0 ? 0 : 1), 0);

describe('voxels', () => {
  it('remplit une boîte de cubes', () => {
    expect(count(voxelize([box(0, 0, 0, 2, 1, 2, 0xffffff)], 0.5).cells)).toBe(4 * 2 * 4);
  });

  it('réunit les faces d’un cube uni en six carrés', () => {
    expect(buildVoxels([box(0, 0, 0, 2, 2, 2, 0xffffff)], 0.5)).toMatchObject({ positions: { length: 6 * 4 * 3 }, indices: { length: 6 * 2 * 3 } });
  });

  it('garde un poteau plus fin qu’un cube sur toute sa hauteur', () => {
    for (const x of [0, 0.06, 0.13]) {
      const { cells, size } = voxelize([cyl(x, 0, 0, 0.05, 3, 0.05, 0x111111, { taper: 0.5 })], 0.125);
      for (let y = 0; y < size[1]; y++) expect(count(cells.slice(y * size[0] * size[2], (y + 1) * size[0] * size[2]))).toBeGreaterThan(0);
    }
  });

  it('garde la matière de chaque cube : plein, vitre ou lumière', () => {
    const { colors } = buildVoxels([box(0, 0, 0, 1, 1, 1, 0xffffff), box(3, 0, 0, 1, 1, 1, 0xffee88, { glow: 'window' }), box(6, 0, 0, 1, 1, 1, 0xffee88, { glow: 'light' })], 0.5);
    const codes = [...new Set(Array.from(colors).filter((_, i) => i % 4 === 3))].map((code) => code / 65_535);
    expect(codes.sort()).toEqual([LAYER_CODES.light, LAYER_CODES.window, LAYER_CODES.solid].map((code) => expect.closeTo(code, 3) as number));
  });

  it('creuse une embrasure dans un mur, sans toucher au reste', () => {
    const wall = box(0, 0, 0, 2, 2, 1, 0xffffff);
    expect(count(voxelize([wall, box(0, 0, 0.25, 1, 1, 0.5, 0xffffff, { cut: true })], 0.5).cells)).toBe(4 * 4 * 2 - 4);
  });

  it('accepte un modèle vide', () => {
    expect(new Kit().object([], { voxel: 0.5 }).children).toEqual([]);
  });
});

describe('surfaces au sol', () => {
  it('oriente les faces vers l’extérieur', () => {
    const { positions, normals } = buildPlain([box(0, -0.5, 0, 1, 1, 1, 0xffffff), cyl(0, -0.5, 0, 1, 1, 1, 0xffffff)]);
    expect(positions.length).toBeGreaterThan(72);
    for (let i = 0; i < positions.length; i += 3) {
      expect([0, 1, 2].reduce((sum, axis) => sum + positions[i + axis] * normals[(i / 3) * 4 + axis], 0)).toBeGreaterThan(0);
    }
  });
});

describe('modèles', () => {
  it('reflète et déplace', () => {
    expect(pair(box(1, 0, 0, 1, 1, 1, 0)).map((p) => p.at[0])).toEqual([1, -1]);
    const [turned] = place([box(1, 0, 0, 1, 1, 1, 0)], 5, 0, 0, Math.PI / 2);
    expect(turned.at[0]).toBeCloseTo(5);
    expect(turned.at[2]).toBeCloseTo(-1);
  });
});

describe('obstacles', () => {
  const wall = () => {
    const colliders = new Colliders();
    return { colliders, box: colliders.add(0, 0, 4, 1, 3) };
  };

  it('repoussent hors du mur, même depuis l’intérieur', () => {
    const { colliders } = wall();
    expect(colliders.push(0, 0, 0.7, 0.5)).toEqual({ x: 0, z: 1, hit: true });
    expect(Math.abs(colliders.push(0, 0, 0.1, 0.5).z)).toBeCloseTo(1);
    expect(colliders.push(0, 0, 5, 0.5).hit).toBe(false);
  });

  it('laissent marcher dessus', () => {
    const { colliders } = wall();
    expect(colliders.push(0, 3, 0, 0.5).hit).toBe(false);
    expect(colliders.floor(0, 3, 0, 0.5)).toBe(3);
    expect(colliders.floor(0, 0, 0, 0.5)).toBe(-Infinity);
  });

  it('arrêtent aussi le museau et la queue', () => {
    const { colliders } = wall();
    const facing = colliders.pushBody(0, 0, 1.1, Math.PI);
    for (const { ahead, radius } of BODY) expect(facing.z - ahead - radius).toBeGreaterThanOrEqual(0.5 - 1e-3);
  });

  it('se posent tournés, comme l’objet', () => {
    const colliders = new Colliders();
    colliders.addFootings([{ x: 1, z: 0, w: 4, d: 0.5, top: 2 }], 10, 0, Math.PI / 2);
    expect(colliders.free(10, 0, -2.5, 0.3)).toBe(false);
    expect(colliders.free(12, 0, 0, 0.3)).toBe(true);
  });

  it('arrêtent une voiture lancée à pleine vitesse, même en un seul grand pas', () => {
    const { colliders } = wall();
    expect(colliders.advance({ x: 0, z: -4 }, 0, { x: 0, z: 6 }, 0).z).toBeLessThan(0);
    expect(colliders.advance({ x: 8, z: -4 }, 0, { x: 8, z: 6 }, 0)).toEqual({ x: 8, z: 6 });
  });

  it('disparaissent une fois retirés', () => {
    const { colliders, box: added } = wall();
    colliders.remove(added);
    colliders.remove(added);
    expect(colliders.push(0, 0, 0, 0.5).hit).toBe(false);
  });
});

describe('emprises', () => {
  const footprint = (model: Parameters<typeof voxelize>[0]) => footingsOf(voxelize(model, 0.125), 0.125);

  it('suivent les cubes : un mur devient un seul rectangle', () => {
    expect(footprint([box(0, 0, 0, 3, 3, 0.5, 0xffffff)])).toEqual([{ x: 0, z: 0, w: 3, d: 0.5, top: 3 }]);
  });

  it('laissent passer sous un auvent, mais pas à travers son poteau', () => {
    const footings = footprint([box(0, 2.5, 0, 4, 0.25, 2, 0xffffff), box(1.75, 0, 0, 0.25, 2.5, 0.25, 0xffffff)]);
    expect(footings).toHaveLength(1);
    expect(footings[0].w).toBeLessThanOrEqual(0.5);
  });

  it('ignorent ce qu’on enjambe', () => {
    expect(footprint([box(0, 0, 0, 2, 0.125, 2, 0xffffff)])).toEqual([]);
  });

  it('fondent un rebord de fenêtre dans son mur, mais gardent un passage', () => {
    const wall = { x: 0, z: 0, w: 6, d: 4, top: 8 };
    expect(simplify([wall, { x: 1, z: 2.1, w: 1.5, d: 0.25, top: 1 }])).toEqual([{ x: 0, z: expect.closeTo(0.1125) as number, w: 6, d: expect.closeTo(4.225) as number, top: 8 }]);
    const passage = [wall, { x: 9, z: 0, w: 6, d: 4, top: 8 }];
    expect(simplify(passage)).toEqual(passage);
  });

  it('résument une tour ronde en quelques blocs, sans boucher la porte', () => {
    const plant = [cyl(-3, 0, -3, 5, 8, 5, 0xffffff, { taper: 0.6 }), cyl(3, 0, -3, 5, 8, 5, 0xffffff, { taper: 0.6 }), box(0, 0, 1, 10, 4, 3, 0xffffff), box(-3, 0, 3.5, 2, 4, 2, 0xffffff), box(3, 0, 3.5, 2, 4, 2, 0xffffff)];
    const grid = voxelize(plant, 0.25);
    expect(footingsOf(grid, 0.25, { precise: true }).length).toBeGreaterThan(20);
    for (const blocks of [5, 4]) {
      const footings = footingsOf(grid, 0.25, { precise: true, blocks });
      expect(footings.filter((f) => f.top > 0.45).length).toBeLessThanOrEqual(blocks);
      expect(footings.some((f) => Math.abs(f.x) < f.w / 2 && Math.abs(3.5 - f.z) < f.d / 2)).toBe(false);
      for (const x of [-3, 3]) expect(footings.some((f) => Math.abs(x - f.x) < f.w / 2 && Math.abs(-3 - f.z) < f.d / 2 && f.top >= 7)).toBe(true);
    }
  });

  it('suivent le toit, pas l’antenne ; une tour a son propre bloc, sans effet au sol', () => {
    const podium = [box(0, 0, 0, 8, 6, 8, 0xffffff), box(-2, 6, -2, 4, 14, 4, 0xffffff), box(3, 6, 3, 0.25, 8, 0.25, 0xffffff)];
    const footings = footingsOf(voxelize(podium, 0.25), 0.25, { precise: true, blocks: 5 });
    expect(footings).toEqual([
      { x: 0, z: 0, w: 8, d: 8, top: 6 },
      { x: -2, z: -2, w: 4, d: 4, top: 20, from: 5.55 },
    ]);
    const colliders = new Colliders();
    colliders.addFootings(footings, 0, 0);
    // Au-dessus du socle, l'air est libre, et l'on s'y pose ; la tour, elle, arrête.
    expect(colliders.free(2.5, 7, 2.5, 0.4)).toBe(true);
    expect(colliders.floor(2.5, 7, 2.5, 0.48)).toBe(6);
    expect(colliders.free(-2, 7, -2, 0.4)).toBe(false);
    expect(colliders.free(-2, 0, -2, 0.4)).toBe(false);
  });

  it('ne confondent pas une caisse sur laquelle on saute avec le mur d’à côté', () => {
    const crate = [{ x: 0, z: 0, w: 4, d: 4, top: 6 }, { x: 3, z: 0, w: 2, d: 4, top: 1 }];
    expect(simplify(crate)).toEqual(crate);
  });
});

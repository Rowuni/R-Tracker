import { InstancedMesh, Mesh, type Material, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Kit, at } from './kit';
import { box } from './model';
import { NEAR, Pools } from './pool';

const opacities = (object: Object3D): number[] => {
  const found: number[] = [];
  object.traverse((o) => { if (o instanceof Mesh && (o.material as Material).colorWrite) found.push((o.material as Material).opacity); });
  return found;
};

describe('transparence', () => {
  const kit = new Kit();
  const cube = () => kit.object([box(0, 0, 0, 1, 1, 1, 0xffffff)], { voxel: 0.25 }, 'cube');

  it('rend un objet transparent puis de nouveau plein, sans toucher aux autres', () => {
    const [house, neighbour] = [cube(), cube()];
    kit.fade(house, 0.2, 3);
    expect([opacities(house), opacities(neighbour)]).toEqual([[0.2], [1]]);
    kit.fade(house, 1);
    expect(opacities(house)).toEqual([1]);
  });

  it('ne dessine rien pour un modèle vide', () => {
    expect(opacities(kit.object([], { voxel: 0.25 }))).toEqual([]);
  });
});

describe('exemplaires', () => {
  const setup = () => {
    const [kit, pools] = [new Kit(), new Pools()];
    const add = (sector: number, x: number) => pools.add('cube', sector, at(x, 0, 0), 3, () => kit.piece([box(0, 0, 0, 1, 1, 1, 0xffffff)], { voxel: 0.5 }, 'cube'));
    /** Abscisses dessinées de près, puis de loin. */
    const drawn = () => {
      const found: number[][] = [];
      pools.root.traverse((o) => { if (o instanceof InstancedMesh) found.push(Array.from({ length: o.count }, (_, i) => (o.instanceMatrix.array as Float32Array)[i * 16 + 12])); });
      return found;
    };
    return { pools, add, drawn };
  };

  it('se partagent entre les proches, les lointains et ceux hors de vue', () => {
    const { pools, add, drawn } = setup();
    [[1, 10], [1, 11], [2, 20], [3, 30], [4, 40]].forEach(([sector, x]) => add(sector, x));
    pools.compose(new Map([[1, NEAR], [2, 3], [3, 4]]), true);
    expect(drawn()).toEqual([[10, 11], [20]]);
  });

  it('se cachent un par un, et s’en vont avec leur secteur', () => {
    const { pools, add, drawn } = setup();
    const levels = new Map([[1, NEAR]]);
    const [first] = [add(1, 10), add(1, 11)];
    pools.show(first, false);
    pools.compose(levels, true);
    expect(drawn()[0]).toEqual([11]);
    pools.show(first, true);
    pools.compose(levels, false);
    expect(drawn()[0]).toEqual([10, 11]);
    pools.remove(1);
    expect(pools.root.children).toEqual([]);
  });
});

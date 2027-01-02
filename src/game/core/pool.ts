import { Box3, Group, InstancedMesh, Sphere, Vector3, type BufferGeometry, type Material, type Matrix4 } from 'three';

/** Ce qu'il faut pour dessiner un modèle. */
export interface Piece {
  geometry: BufferGeometry;
  /** La même, sans ombre dans les creux, pour les exemplaires éloignés. */
  light: BufferGeometry;
  material: Material;
  /** Porte et reçoit une ombre, de près. */
  shadow: boolean;
  /** Reste à plat, sans ombre : un halo de lumière. */
  glow?: boolean;
}

/** Ce qu'un secteur montre : rien, tout avec ses ombres, ou ce qui se voit encore à cette distance. */
export const HIDDEN = 0;
export const NEAR = 1;
/** Jusqu'où un objet reste dessiné : quelques pas, une rue, ou jusqu'au brouillard. */
export type Reach = 2 | 3 | 4;

/** Exemplaires posés dans un même secteur. */
interface Cell {
  matrices: Float32Array;
  off: Uint8Array;
  count: number;
  gone: number;
  /** Où sont posés les exemplaires, et le plus grand agrandissement. */
  area: Box3;
  scale: number;
  /** Comment ils ont été dessinés la dernière fois ; null : pas du tout. */
  side: Side | null;
}
type Side = 'near' | 'far';

/** Un exemplaire, pour le cacher ou le remontrer. */
export interface Copy {
  pool: Pool;
  sector: number;
  index: number;
}

const STRIDE = 16;
/** Marge autour des modèles que le vent fait bouger, en mètres. */
const SWAY = 0.5;
const spot = new Vector3();

function place(cell: Cell, index: number, matrix: Matrix4): void {
  matrix.toArray(cell.matrices, index * STRIDE);
  cell.area.expandByPoint(spot.setFromMatrixPosition(matrix));
  cell.scale = Math.max(cell.scale, matrix.getMaxScaleOnAxis());
}

/** Tous les exemplaires d'un même modèle, en deux dessins : ceux d'à côté, qui ont une ombre, et les autres. */
class Pool {
  readonly root = new Group();
  dirty = false;
  private readonly piece: Piece;
  private readonly reach: Reach;
  private readonly cells = new Map<number, Cell>();
  private meshes: { near: InstancedMesh; far: InstancedMesh } | null = null;
  private readonly room = { near: 0, far: 0 };

  constructor(piece: Piece, reach: Reach) {
    this.piece = piece;
    this.reach = reach;
    this.root.matrixAutoUpdate = false;
  }

  add(sector: number, matrix: Matrix4): Copy {
    let cell = this.cells.get(sector);
    if (!cell) {
      cell = { matrices: new Float32Array(STRIDE * 4), off: new Uint8Array(4), count: 0, gone: 0, area: new Box3(), scale: 0, side: null };
      this.cells.set(sector, cell);
    }
    if (cell.count === cell.off.length) {
      const [matrices, off] = [new Float32Array(cell.matrices.length * 2), new Uint8Array(cell.off.length * 2)];
      matrices.set(cell.matrices);
      off.set(cell.off);
      cell.matrices = matrices;
      cell.off = off;
    }
    const index = cell.count++;
    place(cell, index, matrix);
    this.dirty = true;
    return { pool: this, sector, index };
  }

  move(sector: number, index: number, matrix: Matrix4): void {
    const cell = this.cells.get(sector);
    if (!cell) return;
    place(cell, index, matrix);
    this.dirty = true;
  }

  show(sector: number, index: number, on: boolean): void {
    const cell = this.cells.get(sector);
    const off = on ? 0 : 1;
    if (!cell || cell.off[index] === off) return;
    cell.off[index] = off;
    cell.gone += off ? 1 : -1;
    this.dirty = true;
  }

  /** Vrai s'il ne reste plus aucun exemplaire. */
  remove(sector: number): boolean {
    if (this.cells.delete(sector)) this.dirty = true;
    return this.cells.size === 0;
  }

  /** De près, de loin, ou pas du tout, à cette distance. */
  private sideAt(level: number): Side | null {
    return level === HIDDEN || level > this.reach ? null : level === NEAR ? 'near' : 'far';
  }

  /** Vrai si l'un de ces secteurs ne se dessine plus comme avant. */
  stale(levels: ReadonlyMap<number, number>, changed: readonly number[]): boolean {
    return this.dirty || changed.some((sector) => {
      const cell = this.cells.get(sector);
      return cell !== undefined && cell.side !== this.sideAt(levels.get(sector) ?? HIDDEN);
    });
  }

  compose(levels: ReadonlyMap<number, number>): void {
    this.dirty = false;
    const need = { near: 0, far: 0 };
    const shown: [Cell, Side][] = [];
    for (const [sector, cell] of this.cells) {
      const side = cell.side = this.sideAt(levels.get(sector) ?? HIDDEN);
      if (!side) continue;
      need[side] += cell.count - cell.gone;
      shown.push([cell, side]);
    }
    if (need.near > this.room.near || need.far > this.room.far) this.grow(need);
    const { meshes } = this;
    if (!meshes) return;
    const at = { near: 0, far: 0 };
    const reach = { near: { area: new Box3(), scale: 0 }, far: { area: new Box3(), scale: 0 } };
    for (const [cell, side] of shown) {
      reach[side].area.union(cell.area);
      reach[side].scale = Math.max(reach[side].scale, cell.scale);
      const target = meshes[side].instanceMatrix.array as Float32Array;
      if (cell.gone === 0) {
        target.set(cell.matrices.subarray(0, cell.count * STRIDE), at[side] * STRIDE);
        at[side] += cell.count;
        continue;
      }
      for (let i = 0; i < cell.count; i++) {
        if (cell.off[i]) continue;
        target.set(cell.matrices.subarray(i * STRIDE, (i + 1) * STRIDE), at[side] * STRIDE);
        at[side]++;
      }
    }
    for (const side of ['near', 'far'] as const) {
      const mesh = meshes[side];
      mesh.count = at[side];
      mesh.visible = at[side] > 0;
      if (mesh.visible) this.enclose(mesh, reach[side]);
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, at[side] * STRIDE);
      mesh.instanceMatrix.needsUpdate = mesh.visible;
    }
  }

  /** Sphère qui contient tous les exemplaires dessinés : hors du champ, three.js saute le dessin. */
  private enclose(mesh: InstancedMesh, { area, scale }: Pick<Cell, 'area' | 'scale'>): void {
    const { geometry } = mesh;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    mesh.boundingSphere ??= new Sphere();
    area.getBoundingSphere(mesh.boundingSphere);
    mesh.boundingSphere.radius += (center.length() + radius) * scale + SWAY;
  }

  private grow(need: { near: number; far: number }): void {
    this.empty();
    const roomy = (now: number, wanted: number) => (wanted > now ? Math.ceil(wanted * 1.5) + 4 : now);
    this.room.near = roomy(this.room.near, need.near);
    this.room.far = roomy(this.room.far, need.far);
    const { geometry, light, material, shadow, glow = false } = this.piece;
    const make = (side: 'near' | 'far') => {
      const mesh = new InstancedMesh(side === 'near' ? geometry : light, material, this.room[side]);
      mesh.count = 0;
      mesh.matrixAutoUpdate = false;
      // Au loin, ni ombre portée ni ombre reçue : la carte des ombres ne va pas jusque-là.
      mesh.castShadow = shadow && side === 'near';
      mesh.receiveShadow = !glow && side === 'near';
      this.root.add(mesh);
      return mesh;
    };
    this.meshes = { near: make('near'), far: make('far') };
  }

  private empty(): void {
    this.meshes?.near.dispose();
    this.meshes?.far.dispose();
    this.root.clear();
    this.meshes = null;
  }

  dispose(): void {
    this.empty();
    this.cells.clear();
  }
}

/** Décor posé à l'origine, qui ne bouge jamais : three.js n'a pas à recalculer sa place à chaque image. */
export function freeze(group: Group): void {
  group.matrixAutoUpdate = false;
  group.updateMatrixWorld = () => undefined;
}

/** Réserve d'objets : un modèle répété mille fois ne coûte qu'un dessin. */
export class Pools {
  readonly root = new Group();
  private readonly pools = new Map<string, Pool>();

  constructor() {
    freeze(this.root);
  }

  add(key: string, sector: number, matrix: Matrix4, reach: Reach, piece: () => Piece): Copy {
    let pool = this.pools.get(key);
    if (!pool) {
      pool = new Pool(piece(), reach);
      this.pools.set(key, pool);
      this.root.add(pool.root);
    }
    return pool.add(sector, matrix);
  }

  show({ pool, sector, index }: Copy, on: boolean): void {
    pool.show(sector, index, on);
  }

  move({ pool, sector, index }: Copy, matrix: Matrix4): void {
    pool.move(sector, index, matrix);
  }

  remove(sector: number): void {
    for (const [key, pool] of this.pools) {
      if (!pool.remove(sector)) continue;
      pool.dispose();
      this.root.remove(pool.root);
      this.pools.delete(key);
    }
  }

  /** Prépare les dessins ; `changed` : secteurs qui se sont approchés, éloignés, ou qui ont quitté le champ. */
  compose(levels: ReadonlyMap<number, number>, changed: readonly number[]): void {
    for (const pool of this.pools.values()) if (pool.stale(levels, changed)) pool.compose(levels);
  }

  dispose(): void {
    this.pools.forEach((pool) => pool.dispose());
    this.pools.clear();
    this.root.clear();
  }
}

import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { pace, type Point } from './nav';

const STEP = 0.85;
const MAX = 220;
/** Longueur du début de piste qui grandit devant le renard, en mètres. */
const START = 2.2;
const UP = new Vector3(0, 1, 0);

/** Traînée jaune au sol, du renard à son but : elle s'efface derrière lui à mesure qu'il avance. */
export class Trail {
  readonly object = new InstancedMesh(new BoxGeometry(0.26, 0.05, 0.52), new MeshBasicMaterial({ color: 0xffc22e }), MAX);
  private marks: { at: Vector3; turn: Quaternion }[] = [];
  /** Bout de la piste posée. */
  end: Point | null = null;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();

  constructor() {
    this.object.frustumCulled = false;
    this.object.count = 0;
  }

  get empty(): boolean {
    return this.marks.length === 0;
  }

  /** Longueur restante, en mètres. */
  get length(): number {
    return this.marks.length * STEP;
  }

  /** `ground` : hauteur du sol sous un point. `extend` : ajoute au bout de ce qui est déjà posé. */
  lay(path: readonly Point[], ground: (x: number, z: number) => number, extend = false): void {
    // Compté depuis le but : les marques ne glissent pas quand le trajet est recalculé.
    const marks = pace([...path].reverse(), STEP).reverse().slice(0, MAX)
      .map(({ x, z, yaw }) => ({ at: new Vector3(x, ground(x, z) + 0.09, z), turn: new Quaternion().setFromAxisAngle(UP, yaw + Math.PI) }));
    this.marks = (extend ? [...this.marks, ...marks] : marks).slice(0, MAX);
    this.end = path[path.length - 1] ?? null;
  }

  clear(): void {
    this.marks = [];
    this.end = null;
    this.object.count = 0;
  }

  /** Oublie ce qui est dépassé ; faux si le renard s'est écarté du chemin de plus de `stray` mètres. */
  follow({ x, z }: Point, stray = 4): boolean {
    let nearest = Infinity;
    let index = 0;
    // Seulement le début : un chemin peut repasser près de lui-même.
    this.marks.slice(0, 40).forEach(({ at }, i) => {
      const distance = Math.hypot(at.x - x, at.z - z);
      if (distance < nearest) {
        nearest = distance;
        index = i;
      }
    });
    if (nearest < stray * 0.55) this.marks.splice(0, index);
    return nearest < stray;
  }

  update(time: number, { x, z }: Point): void {
    this.marks.forEach(({ at, turn }, i) => {
      const near = Math.min(1, Math.max(0, (Math.hypot(at.x - x, at.z - z) - 0.7) / START));
      // Une vague court vers le but.
      const wave = 1 + 0.55 * Math.max(0, Math.sin(time * 5 - i * 0.55)) ** 3;
      this.object.setMatrixAt(i, this.matrix.compose(at, turn, this.scale.set(near * wave, near, near * wave)));
    });
    this.object.count = this.marks.length;
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}

import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Glow, Prim } from './model';

/** Matière d'un cube : pleine, vitre éclairée la nuit, ou lumière. */
export type Layer = 'solid' | Glow;
/** Portée par chaque sommet, à la place de la transparence : un seul dessin suffit pour tout l'objet. */
export const LAYER_CODES: Readonly<Record<Layer, number>> = { solid: 1, window: 2 / 3, light: 1 / 3 };
/** Cube plein à l'abri d'un autre : la neige n'y tombe pas. Assez près de 1 pour rester « plein ». */
export const COVERED = 0.9;

type Values = Float32Array | Int8Array | Uint16Array | Uint32Array;

/** Tableau de nombres qui grandit sans tout recopier à chaque ajout. */
class Growing<T extends Values> {
  data: T;
  length = 0;
  private readonly make: (size: number) => T;

  constructor(make: (size: number) => T) {
    this.make = make;
    this.data = make(1024);
  }

  room(count: number): void {
    if (this.length + count <= this.data.length) return;
    const next = this.make(Math.max(this.data.length * 2, this.length + count));
    next.set(this.data);
    this.data = next;
  }

  get values(): T {
    return this.data.slice(0, this.length) as T;
  }
}

const INT8 = 127;
const UINT16 = 65_535;

export type Corner = readonly [x: number, y: number, z: number];
export type Corners = readonly [Corner, Corner, Corner, Corner];

/** Triangles prêts pour la carte graphique : quatre sommets par rectangle, que deux triangles se partagent. */
export class MeshData {
  private readonly points = new Growing((n) => new Float32Array(n));
  private readonly sides = new Growing((n) => new Int8Array(n));
  private readonly tints = new Growing((n) => new Uint16Array(n));
  private readonly order = new Growing((n) => new Uint32Array(n));

  get positions(): Float32Array {
    return this.points.values;
  }

  /** Normales sur un octet, quatre par sommet : la dernière ne sert qu'à l'alignement. */
  get normals(): Int8Array {
    return this.sides.values;
  }

  get colors(): Uint16Array {
    return this.tints.values;
  }

  get indices(): Uint32Array {
    return this.order.values;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, code = 1): number {
    const { points, sides, tints } = this;
    points.room(3);
    sides.room(4);
    tints.room(4);
    const index = points.length / 3;
    points.data[points.length] = x;
    points.data[points.length + 1] = y;
    points.data[points.length + 2] = z;
    points.length += 3;
    sides.data[sides.length] = nx * INT8;
    sides.data[sides.length + 1] = ny * INT8;
    sides.data[sides.length + 2] = nz * INT8;
    sides.length += 4;
    tints.data[tints.length] = r * UINT16;
    tints.data[tints.length + 1] = g * UINT16;
    tints.data[tints.length + 2] = b * UINT16;
    tints.data[tints.length + 3] = Math.round(code * UINT16);
    tints.length += 4;
    return index;
  }

  /** Un rectangle d'une seule couleur, coins dans le sens direct vu de face. */
  quad([a, b, c, d]: Corners, [nx, ny, nz]: readonly [number, number, number], color: number, shade = 1): void {
    const [red, green, blue] = linear(color);
    const [p, q, s, t] = [a, b, c, d].map(([x, y, z]) => this.vertex(x, y, z, nx, ny, nz, red * shade, green * shade, blue * shade));
    this.triangle(p, q, s);
    this.triangle(p, s, t);
  }

  triangle(a: number, b: number, c: number): void {
    const { order } = this;
    order.room(3);
    order.data[order.length] = a;
    order.data[order.length + 1] = b;
    order.data[order.length + 2] = c;
    order.length += 3;
  }
}

const colors = new Map<number, readonly [number, number, number]>();
/** Couleur dans l'espace linéaire, celui des calculs de lumière. */
export function linear(hex: number): readonly [number, number, number] {
  let rgb = colors.get(hex);
  if (!rgb) {
    const c = new Color(hex);
    rgb = [c.r, c.g, c.b];
    colors.set(hex, rgb);
  }
  return rgb;
}

const Y_AXIS = new Vector3(0, 1, 0);

/** Passe d'une forme unité (de -0,5 à 0,5) à sa place dans le modèle. */
export function matrixOf(prim: Prim, minSize = 0): Matrix4 {
  const rotation = new Quaternion().setFromAxisAngle(Y_AXIS, prim.yaw ?? 0);
  if (prim.turn) rotation.multiply(new Quaternion().setFromEuler(new Euler(...prim.turn)));
  const scale = new Vector3(...prim.size.map((s) => Math.max(s, minSize)));
  return new Matrix4().compose(new Vector3(...prim.at), rotation, scale);
}

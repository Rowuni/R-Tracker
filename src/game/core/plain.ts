import { BoxGeometry, CylinderGeometry, Vector3 } from 'three';
import { MeshData, linear, matrixOf } from './mesh-data';
import type { Model } from './model';

const triangles = (geometry: BoxGeometry | CylinderGeometry): Float32Array => Float32Array.from(geometry.toNonIndexed().getAttribute('position').array);
const units: { box?: Float32Array; cyl?: Float32Array } = {};

/** Grandes surfaces au sol (boîtes et disques) dessinées telles quelles : la matière y ajoute les cubes. */
export function buildPlain(model: Model): MeshData {
  const data = new MeshData();
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const ab = new Vector3();
  const normal = new Vector3();
  for (const prim of model) {
    const unit = prim.kind === 'box' ? (units.box ??= triangles(new BoxGeometry(1, 1, 1))) : (units.cyl ??= triangles(new CylinderGeometry(0.5, 0.5, 1, 40)));
    const matrix = matrixOf(prim);
    const [r, g, b] = linear(prim.color);
    for (let i = 0; i < unit.length; i += 9) {
      p.forEach((v, k) => v.fromArray(unit, i + k * 3).applyMatrix4(matrix));
      normal.subVectors(p[2], p[1]).cross(ab.subVectors(p[0], p[1])).normalize();
      const [a, b2, c] = p.map((v) => data.vertex(v.x, v.y, v.z, normal.x, normal.y, normal.z, r, g, b));
      data.triangle(a, b2, c);
    }
  }
  return data;
}

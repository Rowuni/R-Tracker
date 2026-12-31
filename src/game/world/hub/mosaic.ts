import type { BufferGeometry } from 'three';
import { toGeometry } from '../../core/kit';
import { MeshData } from '../../core/mesh-data';
import { mix } from '../../core/model';
import { PLAZA } from '../layout';

const [CREAM, SAND, CLAY, BRICK, TEAL, DEEP, LIGHT] = [0xeadbbb, 0xdcc296, 0xcf8a5f, 0xb5613f, 0x4fa596, 0x2f7f78, 0xf7efdc];
/** Rayons de la rose des vents : ses quatre grandes pointes, les petites, et le creux entre deux. */
const [LONG, SHORT, NOTCH] = [9, 7.4, 5];

/** Une rose des vents : ses pointes, bicolores, et un cercle autour. */
function compassAt(radius: number, angle: number): number {
  const point = Math.round(angle / (Math.PI / 4));
  const off = angle - point * (Math.PI / 4);
  const major = point % 2 === 0;
  const [tip, half] = [major ? LONG : SHORT, Math.PI / 8];
  const reach = (tip * NOTCH * Math.sin(half)) / (tip * Math.sin(Math.abs(off)) + NOTCH * Math.sin(half - Math.abs(off)));
  if (radius >= reach) return radius > LONG - 0.25 ? BRICK : LIGHT;
  const [lit, shaded] = major ? [CLAY, BRICK] : [TEAL, DEEP];
  return off > 0 ? lit : shaded;
}

/** Au bord, des triangles qui se répondent entre deux liserés. */
function friezeAt(x: number, z: number, edge: number): number {
  if (edge > 19.5 || edge <= 18.25) return BRICK;
  return ((((x + z) * 0.8) % 2) + 2) % 2 < 1 ? CLAY : LIGHT;
}

/** Couleur d'un pavé de la place : une rose des vents autour de la fontaine, un anneau, et une frise au bord. */
function pavingAt(x: number, z: number): number {
  const [radius, angle] = [Math.hypot(x, z), Math.atan2(x, z)];
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 18) return friezeAt(x, z, edge);
  if (radius < LONG + 0.25) return compassAt(radius, angle);
  // Une allée claire part de chaque pointe vers les arches.
  const along = Math.min(Math.abs(x), Math.abs(z));
  if (along < 2) return along > 1.75 ? CLAY : Math.floor(edge / 1.5) % 2 ? LIGHT : CREAM;
  if (radius > 14 && radius < 14.75) return Math.floor((angle / (Math.PI * 2)) * 72 + 72) % 2 ? DEEP : LIGHT;
  if (radius > 13.75 && radius < 15) return BRICK;
  // Ailleurs, des pavés en éventail, d'un ton à l'autre.
  return mix(CREAM, SAND, Math.floor(radius * 1.35 + Math.abs(Math.sin(angle * 12)) * 1.1) % 2 ? 0.25 : 0.8);
}

/** Un doigt au-dessus de la dalle. */
const MOSAIC = 0.115;
/** Côté d'un pavé, en mètres. */
const PAVER = 0.25;

/** La mosaïque de la place, d'un seul dessin : les pavés voisins d'une même couleur sont réunis. */
export function mosaicGeometry(): BufferGeometry {
  const data = new MeshData();
  const count = (PLAZA * 2) / PAVER;
  const at = (i: number) => -PLAZA + i * PAVER;
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < count;) {
      const color = pavingAt(at(i + 0.5), at(j + 0.5));
      let end = i + 1;
      while (end < count && pavingAt(at(end + 0.5), at(j + 0.5)) === color) end++;
      data.quad([[at(i), MOSAIC, at(j)], [at(i), MOSAIC, at(j + 1)], [at(end), MOSAIC, at(j + 1)], [at(end), MOSAIC, at(j)]], [0, 1, 0], color);
      i = end;
    }
  }
  return toGeometry(data);
}

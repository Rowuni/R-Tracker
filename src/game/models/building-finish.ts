import { Box3, Vector3 } from 'three';
import { matrixOf } from '../core/mesh-data';
import { box, type Model, type Prim } from '../core/model';
import { voxelize } from '../core/voxel';
import type { Building } from './building-parts';

/** Poussière d'une entreprise qui n'a jamais répondu. */
export const DUST = 0x9b968c;
const WEB = 0xf4f2ec;
/** Cubes d'une toile dans un angle, en marches d'escalier : `s`, son côté. Le coin est en 0, 0, la toile descend vers l'intérieur. */
const web = (s: number, size: number): readonly (readonly [number, number])[] => [0, 1, 2].flatMap((ring): [number, number][] => {
  const reach = ((ring + 1) / 3) * size;
  const steps = Math.max(2, Math.round(reach / 0.25));
  return Array.from({ length: steps }, (_, i) => [-s * ((i + 0.5) / steps) * reach, -(1 - (i + 0.5) / steps) * reach]);
}).concat(Array.from({ length: Math.round(size / 0.25) }, (_, i) => [-s * i * 0.18, -i * 0.18]));

/** Part d'une toile qui doit toucher le mur : en dessous, elle flotterait. */
const HELD = 0.85;
/** Rien sous cette hauteur : les toiles s'y confondraient avec la porte et les vitrines. */
const ABOVE = 3;

/** Deux toiles, dans les angles les plus hauts où elles touchent vraiment le mur, sans cacher l'enseigne. `walls` : haut des murs. */
export function cobwebs(model: Model, width: number, walls: number, sign: Building['sign']): Prim[] {
  const { cells, size: [w, h, d], origin } = voxelize(model, 0.25);
  /** Face avant du bâtiment à cet endroit ; null s'il n'y a que du vide. */
  const face = (x: number, y: number): number | null => {
    const [i, j] = [Math.floor(x / 0.25 + 1e-6) - origin[0], Math.floor(y / 0.25 + 1e-6) - origin[1]];
    if (i < 0 || j < 0 || i >= w || j >= h) return null;
    for (let k = d - 1; k >= 0; k--) if (cells[i + w * (k + d * j)] !== 0) return (k + 1 + origin[2]) * 0.25;
    return null;
  };
  return ([[1, 3], [-1, 2.25]] as const).flatMap(([s, size]) => {
    const spots = web(s, size);
    let best: Prim[] = [];
    // Sous le toit, puis plus bas ; un rez-de-chaussée trop court les laisse monter aux étages.
    const heights = Array.from({ length: h }, (_, i) => walls - 0.125 - i * 0.25);
    for (const y of [...heights.filter((v) => v > ABOVE + size * 0.6), ...heights.map((v) => 2 * walls - v)]) {
      for (let inward = 0.125; inward < width / 2 - 0.5; inward += 0.25) {
        const x = s * (width / 2 - inward);
        const plane = face(x - s * 0.5, y - 0.5);
        if (plane === null) continue;
        const held = spots.flatMap(([dx, dy]): Prim[] => {
          // Milieu du cube le plus proche : le fil et le mur qui le porte tombent dans la même colonne.
          const [px, py] = [x + dx, y + dy].map((v) => Math.floor(v * 4 + 1e-6) / 4 + 0.125);
          const z = face(px, py);
          if (z === null || Math.abs(z - plane) > 0.3 || py < ABOVE) return [];
          const named = Math.abs(px) < sign.width / 2 + 0.3 && py > sign.y - 0.25 && py < sign.y + 1.5;
          return named && z > sign.z - 0.6 ? [] : [box(px, py - 0.125, z + 0.125, 0.25, 0.25, 0.25, WEB)];
        });
        if (held.length > best.length) best = held;
        if (held.length >= spots.length * HELD) return held;
      }
    }
    return best;
  });
}

/** Hauteur que prend un nom, au plus, sur la façade. */
const SIGN_HEIGHT = 1.3;
function extent(prim: Prim): Box3 {
  return new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5)).applyMatrix4(matrixOf(prim, 0));
}

/** Jusqu'où la pierre du seuil, ou les marches, avancent devant la façade, en mètres. */
export function thresholdOf({ model, depth }: Pick<Building, 'model' | 'depth'>): number {
  const low = model.filter((p) => !p.cut).map(extent).filter(({ min, max }) => min.y < 0.4 && max.y > 0.05 && min.x < 1.25 && max.x > -1.25);
  return Math.min(1.75, Math.max(0.25, ...low.map(({ max }) => max.z - depth / 2)));
}

/** Place l'enseigne devant ce qu'elle recouvre, et retire les fenêtres qu'elle cacherait. */
export function mount(model: Model, sign: Building['sign']): { model: Prim[]; sign: Building['sign'] } {
  const [half, low, high] = [sign.width / 2 + 0.1, sign.y - 0.1, sign.y + SIGN_HEIGHT];
  /** Les bords comptent en cubes : une vitre qui s'arrête au ras de l'enseigne ne la touche pas. */
  const behind = ({ min, max }: Box3): boolean => min.x < half && max.x > -half && min.y < high && max.y > low + 0.1 && max.z > sign.z - 1.6;
  const kept: Prim[] = [];
  for (const prim of model) {
    if (prim.glow === 'window' && prim.size[0] < 3 && behind(extent(prim)) && Math.min(high, prim.at[1] + prim.size[1] / 2) - Math.max(low, prim.at[1] - prim.size[1] / 2) > 0.5) {
      const frame = kept.at(-1);
      if (frame && frame.at[0] === prim.at[0] && frame.at[2] === prim.at[2] && frame.size[0] === prim.size[0] + 0.5) kept.pop();
      continue;
    }
    kept.push(prim);
  }
  const front = Math.max(sign.z - 0.2, ...kept.filter((p) => !p.cut).map(extent).filter(behind).map(({ max }) => (Math.floor(max.z * 4 - 0.5 + 1e-4) + 1) / 4));
  return { model: kept, sign: { ...sign, z: front + 0.2 } };
}

import { CanvasTexture, Group, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { canSpell, fitName, textBox, textModel } from '../core/bitmap';
import type { Kit } from '../core/kit';
import { box, mix } from '../core/model';

export interface Nameplate {
  object: Group;
  dispose: () => void;
}

const MARGIN = 0.2;

/** Le nom d'une entreprise : des lettres de cubes sur un bandeau, éclairées la nuit. */
export function nameplate(kit: Kit, name: string, maxWidth: number, color: number, sizes?: readonly number[]): Nameplate {
  if (!canSpell(name)) return painted(name, maxWidth, color);
  const { lines, voxel } = fitName(name, maxWidth - MARGIN * 2, undefined, sizes);
  // Le cadre suit les lettres, accents compris.
  const text = textBox(lines);
  const width = text.width * voxel + MARGIN * 2;
  const height = text.height * voxel + MARGIN * 1.4;
  const object = new Group();
  const back = kit.object([box(0, 0, 0, width, height, 0.12, mix(color, 0x1d2433, 0.45)), box(0, -0.06, 0.02, width + 0.12, 0.08, 0.2, mix(color, 0xffffff, 0.25))], { voxel: 0.0625, sheltered: true }, `plate:${name}:${color}:${maxWidth}`);
  const letters = kit.object(textModel(lines, voxel, 0xfff1d6, { glow: 'light' }), { voxel, sheltered: true }, `name:${name}:${maxWidth}`);
  // Les lettres sont calées sur la grille : un nombre impair de carrés décale d'un demi.
  letters.position.set(text.width % 2 === 0 ? 0 : voxel / 2, MARGIN * 0.7 + text.below * voxel, 0.06);
  object.add(back, letters);
  return { object, dispose: () => undefined };
}

const HEIGHT = 0.95;
const PIXELS = 72;
const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Alphabets que nos cubes ne savent pas écrire : une enseigne peinte. */
function painted(text: string, width: number, color: number): Nameplate {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PIXELS);
  canvas.height = Math.round(HEIGHT * PIXELS);
  const g = canvas.getContext('2d')!;
  g.fillStyle = css(mix(color, 0x1d2433, 0.45));
  g.fillRect(0, 0, canvas.width, canvas.height);
  let size = 44;
  const font = () => { g.font = `700 ${size}px 'Bricolage Grotesque Variable', 'Segoe UI', sans-serif`; };
  font();
  while (size > 18 && g.measureText(text).width > canvas.width - 24) {
    size -= 1;
    font();
  }
  g.fillStyle = '#fff1d6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, canvas.width / 2, canvas.height / 2 + 3, canvas.width - 24);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  const material = new MeshLambertMaterial({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.35 });
  const geometry = new PlaneGeometry(width, HEIGHT);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(0, HEIGHT / 2, 0.1);
  const object = new Group();
  object.add(mesh);
  return {
    object,
    dispose: () => {
      texture.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}

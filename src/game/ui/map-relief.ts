import { finish, advance, type Job } from '../core/job';
import type { Engine } from '../engine';
import type { Season } from '../season';
import { PIER_HEAD } from '../world/layout';
import { ICE as FROZEN, type Terrain } from '../world/terrain';

/** Zone couverte par le plan, à partir de son coin nord-ouest. */
interface MapArea {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Les deux îles, le pont, la jetée et le môle. */
function areaOf({ bounds: { cx, cz, hx, hz } }: Terrain): MapArea {
  const [north, south] = [cz - hz - 6, Math.max(cz + hz, PIER_HEAD.z + PIER_HEAD.d / 2) + 6];
  return { x: cx - hx - 6, z: north, w: hx * 2 + 12, d: south - north };
}

/** Largeur du fond, en pixels : le relief peut rester flou, les rues se tracent par-dessus. */
const MAX_WIDTH = 1400;
type Shade = readonly [number, number, number];
/** Mer, rivage et sable ; au-dessus, l'herbe fonce avec l'altitude. */
const SHADES: readonly (readonly [number, Shade])[] = [[-2, [94, 170, 200]], [-0.9, [128, 200, 214]], [-0.2, [240, 222, 170]]];
/** L'herbe, puis la roche et la neige des montagnes. */
const HEIGHTS: readonly (readonly [number, Shade])[] = [[0, [168, 214, 126]], [9, [112, 164, 92]], [15, [150, 152, 142]], [25, [186, 190, 192]], [31, [242, 246, 250]]];
/** Une courbe de niveau tous les deux mètres. */
const CONTOUR = 2;
/** Teinte de l'herbe, puis des hauteurs, l'hiver et l'automne. */
const SEASONAL: Partial<Record<Season, readonly Shade[]>> = {
  winter: [[232, 239, 246], [206, 217, 228], [186, 196, 206], [214, 222, 230], [246, 249, 252]],
  autumn: [[204, 188, 116], [160, 142, 84], [150, 146, 132], [186, 190, 192], [242, 246, 250]],
};
const ICE: Shade = [203, 230, 242];

function shadeAt(h: number, below: number, season: Season): Shade {
  const low = SHADES.find(([top]) => h < top);
  if (low) return low[1];
  const next = Math.max(1, HEIGHTS.findIndex(([top]) => h < top));
  const [[from, dark], [to, light]] = h >= HEIGHTS[HEIGHTS.length - 1][0] ? [HEIGHTS[HEIGHTS.length - 2], HEIGHTS[HEIGHTS.length - 1]] : [HEIGHTS[next - 1], HEIGHTS[next]];
  const t = Math.min(1, (h - from) / (to - from));
  const [start, end] = [HEIGHTS.findIndex(([top]) => top === from), HEIGHTS.findIndex(([top]) => top === to)].map((i, k) => SEASONAL[season]?.[i] ?? [dark, light][k]);
  const line = Math.floor(h / CONTOUR) !== Math.floor(Math.max(0, below) / CONTOUR) ? 0.88 : 1;
  return [0, 1, 2].map((i) => (start[i] * (1 - t) + end[i] * t) * line) as unknown as Shade;
}

/** L'ébauche a un point pour tant de points du dessin final. */
const ROUGH = 8;

/** Fond du plan. Le calcul prend une demi-seconde : on montre une ébauche, et le détail se dessine peu à peu. */
class ReliefMap {
  readonly town: string;
  readonly season: Season;
  readonly area: MapArea;
  readonly canvas = document.createElement('canvas');
  private readonly terrain: Terrain;
  private readonly scale: number;
  private work: Job | null;

  constructor({ layout, terrain }: Pick<Engine, 'layout' | 'terrain'>) {
    this.town = layout.id;
    this.season = terrain.season;
    this.terrain = terrain;
    this.area = areaOf(terrain);
    this.scale = Math.min(2, MAX_WIDTH / this.area.w);
    finish(this.paint(ROUGH));
    this.work = this.paint(1);
  }

  /** Continue le détail pendant `budget` millisecondes ; vrai quand il vient d'arriver. */
  refine(budget: number): boolean {
    if (!this.work || !advance(this.work, budget)) return false;
    this.work = null;
    return true;
  }

  private *paint(coarse: number): Job {
    const { area, terrain, canvas } = this;
    const scale = this.scale / coarse;
    const [width, height] = [Math.round(area.w * scale), Math.round(area.d * scale)];
    const image = new ImageData(width, height);
    const line = (j: number, i: number) => terrain.height(area.x + (i + 0.5) / scale, area.z + (j + 0.5) / scale);
    let here = new Float32Array(width);
    let below = new Float32Array(width);
    for (let j = -1, at = 0; j < height; j++) {
      [here, below] = [below, here];
      for (let i = 0; i < width; i++) {
        below[i] = line(j + 1, i);
        if (i % 64 === 63) yield;
      }
      if (j < 0) continue;
      for (let i = 0; i < width; i++, at += 4) {
        const [r, g, b] = Math.abs(here[i] - FROZEN) < 0.01 && terrain.season === 'winter' ? ICE : shadeAt(here[i], below[i], terrain.season);
        image.data[at] = r;
        image.data[at + 1] = g;
        image.data[at + 2] = b;
        image.data[at + 3] = 255;
      }
    }
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.putImageData(image, 0, 0);
  }
}

/** Le relief ne change que lorsque la ville s'agrandit. */
let drawn: ReliefMap | null = null;
export function reliefOf(engine: Pick<Engine, 'layout' | 'terrain'>): ReliefMap {
  if (drawn?.town !== engine.layout.id || drawn.season !== engine.terrain.season) drawn = new ReliefMap(engine);
  return drawn;
}

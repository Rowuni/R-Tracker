import { Box3, Vector3 } from 'three';
import type { Industry } from '../industries';
import type { District } from '../world/layout';
import { ball, box, cone, cyl, mix, pair, place, prism, random, round, pick, type Model, type Prim } from '../core/model';
import { matrixOf } from '../core/mesh-data';
import { voxelize } from '../core/voxel';
import type { Brand } from '../brands';
import { brandBuilding } from './brand-buildings';
import { industryBuilding } from './industry-buildings';

/** Façade vers +z, centrée sur l'origine, dimensions multiples de 0,25 m. */
export interface Building {
  model: Model;
  /** Même clé, même volume. */
  key: string;
  width: number;
  depth: number;
  height: number;
  /** Couleur de la porte et de l'enseigne. */
  accent: number;
  /** Bas de l'enseigne et recul de la façade. */
  sign: { y: number; z: number; width: number };
  /** Où flotte la pancarte de l'étape, quand le toit est trop haut pour qu'on la voie de la rue. */
  board?: readonly [number, number, number];
  /** Où poser quelques plantes, sur un toit plat. */
  garden?: readonly [number, number, number];
  /** Emblème posé sur le toit, qui se voit de loin et bouge un peu. */
  emblem?: { model: Model; y: number; z: number; motion: 'bob' | 'sway' | 'spin' };
  /** Distance entre la façade et l'endroit où l'on frappe ; plus loin s'il y a un perron. */
  porch?: number;
  /** Bouche de la cheminée, d'où sort la fumée. */
  chimney?: readonly [number, number, number];
}
/** Jusqu'où descendent les fondations : sur une pente, aucun bâtiment ne flotte. */
const FOUNDATION = 2;
export const footing = (width: number, depth: number, color = 0xa39c90): Prim => box(0, -FOUNDATION, 0, width, FOUNDATION, depth, color);

/** Ouverture d'une porte, sans son cadre. */
const DOOR = { width: 1.5, height: 2.25 };
const DOORSTEP = 0xcfc8ba;
const BRASS = 0xf2c14e;
const METAL = 0x37414f;

interface WindowOptions {
  frame: number;
  light: number;
  width?: number;
  height?: number;
}

/** Fenêtre sur la façade avant ; `place` la tourne vers les autres côtés. */
export function windowAt(x: number, y: number, z: number, { frame, light, width = 1.25, height = 1.5 }: WindowOptions): Prim[] {
  // Toutes les fenêtres dépassent du mur d'un cube, ni plus ni moins.
  const pane = (w: number, h: number, bottom: number, color: number, options = {}) => box(x, bottom, z + 0.0625, w, h, 0.375, color, options);
  return [pane(width + 0.5, height + 0.5, y - 0.25, frame), pane(width, height, y, light, { glow: 'window' })];
}

/** Vitres éclairées, la nuit. */
export const LIGHTS = [0xffd27a, 0xffe0a3, 0xffc861, 0xf7d9b0];

export function facade(width: number, z: number, floors: readonly number[], options: Omit<WindowOptions, 'light'>, rand: () => number, skip?: (x: number, floor: number) => boolean): Prim[] {
  const count = Math.max(1, Math.floor((width - 1) / 2.5));
  const step = Math.round(((width - 1) / count) * 4) / 4;
  return floors.flatMap((y, floor) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step)
    .filter((x) => !skip?.(x, floor))
    .flatMap((x) => windowAt(Math.round(x * 8) / 8, y, z, { ...options, light: pick(LIGHTS, rand()) })));
}

export function allSides(width: number, depth: number, floors: readonly number[], options: Omit<WindowOptions, 'light'>, rand: () => number, groundFree = true): Prim[] {
  return [
    ...facade(width, depth / 2, floors, options, rand, (_, floor) => groundFree && floor === 0),
    ...place(facade(width, depth / 2, floors, options, rand), 0, 0, 0, Math.PI),
    ...place(facade(depth, width / 2, floors, options, rand), 0, 0, 0, Math.PI / 2),
    ...place(facade(depth, width / 2, floors, options, rand), 0, 0, 0, -Math.PI / 2),
  ];
}

/** Embrasure bordée d'un cadre en relief : le battant est en retrait, le seuil devant. Tout tombe juste sur la grille des cubes. */
const doorway = (z: number, width: number, height: number, frame: number, leaf: number): Prim[] => [
  box(0, 0, z, width + 0.5, height + 0.5, 0.5, frame),
  box(0, 0.25, z + 0.125, width, height, 0.25, frame, { cut: true }),
  box(0, 0.25, z - 0.125, width, height, 0.25, leaf),
  // Enterré, pour ne pas flotter sur une pente.
  box(0, -1, z + 0.5, width + 1, 1.25, 0.5, DOORSTEP),
];

/** Porte pleine à petite vitre. `y` : hauteur du perron. */
export function door(z: number, color: number, x = 0, y = 0): Prim[] {
  const { width, height } = DOOR;
  // Le battant est dans le plan du mur.
  const face = z - 0.125;
  return place([
    ...doorway(z, width, height, 0xfaf4e6, color),
    box(0, 1.5, face, 1, 0.75, 0.25, 0xffd98f, { glow: 'window' }),
    box(0, 0.5, face, 1, 0.75, 0.25, mix(color, 0x1f1a24, 0.28)),
    box(0.625, 1.25, z + 0.125, 0.25, 0.25, 0.25, BRASS),
  ], x, y, 0);
}

/** Porte vitrée à deux battants, une barre à chacun, sous une imposte. */
export function lobby(z: number, color: number): Prim[] {
  const face = z - 0.125;
  return [
    ...doorway(z, 3, 2.75, color, METAL),
    ...pair(box(0.75, 0.5, face, 1, 1.75, 0.25, 0xffe0a3, { glow: 'window' }), box(0.375, 1, z + 0.125, 0.25, 0.75, 0.25, BRASS)),
    box(0, 2.5, face, 2.5, 0.25, 0.25, 0xffe0a3, { glow: 'window' }),
  ];
}

export const awning = (width: number, y: number, z: number, color: number): Prim[] => {
  const stripes = Math.floor(width / 0.75);
  return Array.from({ length: stripes }, (_, i) => box((i - (stripes - 1) / 2) * 0.75, y, z + 0.6, 0.75, 0.15, 1.35, i % 2 ? 0xfdf6ea : color, { turn: [0.32, 0, 0] }));
};

export const planter = (x: number, z: number, flower: number): Prim[] => [
  box(x, 0, z, 1, 0.5, 0.5, 0xa5714a),
  round(x, 0.42, z, 0.95, 0.42, 0.5, 0x5f9d43),
  ...[-0.3, 0, 0.3].map((dx) => ball(x + dx, 0.72, z + 0.06, 0.2, 0.18, 0.2, flower)),
];

const PALETTES = [
  { wall: 0xf4e2c3, trim: 0xffffff, roof: 0xc95f4a, accent: 0x3f8f8a },
  { wall: 0xf2b9a0, trim: 0xfff4e8, roof: 0x7a4a52, accent: 0xd8574a },
  { wall: 0xa9cfc4, trim: 0xffffff, roof: 0x44697a, accent: 0xf2a03d },
  { wall: 0xb9c9e8, trim: 0xffffff, roof: 0x4f5f8f, accent: 0xe0705f },
  { wall: 0xf3d06f, trim: 0xfffaf0, roof: 0x8f5a3c, accent: 0x3c78c8 },
  { wall: 0xc67b62, trim: 0xf6e6d0, roof: 0x55413d, accent: 0x5f9d6f },
  { wall: 0xd7b6dd, trim: 0xffffff, roof: 0x6a4f86, accent: 0xf2b632 },
  { wall: 0xe9ecef, trim: 0xb9c2cc, roof: 0x56616e, accent: 0x2f9e8f },
] as const;

export const SHAPES = ['gable', 'shop', 'brick', 'office', 'loft', 'tower'] as const;
export type Shape = (typeof SHAPES)[number];

export interface CompanySpec {
  seed: number;
  /** Personne n'a jamais répondu : la façade se couvre de poussière et de toiles d'araignée. */
  silent?: boolean;
  /** Une entreprise avec plusieurs candidatures prend de la hauteur. */
  size: number;
  district: District;
  industry?: Industry | null;
  brand?: Brand | null;
}

/** Maisons et boutiques au centre, bureaux dans le quartier d'affaires. */
const STYLES: Readonly<Record<District, readonly Shape[]>> = {
  old: ['gable', 'shop', 'brick', 'shop'],
  business: ['office', 'loft', 'tower', 'brick'],
  sea: ['shop', 'gable'],
  suburb: ['gable', 'brick', 'loft', 'office'],
  far: ['gable', 'shop', 'brick', 'loft'],
};

export function shapeOf({ seed, size, district }: CompanySpec): Shape {
  if (size >= 4) return 'tower';
  const styles = STYLES[district];
  return styles[seed % styles.length];
}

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

/** Immeuble d'une entreprise, fleuri, ou couvert de poussière si elle n'a jamais répondu. */
export function companyBuilding(spec: CompanySpec): Building {
  if (spec.brand) return brandBuilding(spec.brand, spec);
  if (spec.industry) return industryBuilding(spec.industry, spec);
  const { seed, size, silent = false } = spec;
  const shape = shapeOf(spec);
  // Des milliers d'entreprises, mais quelques dizaines de volumes : chacun n'est taillé qu'une fois.
  const tint = (seed >>> 5) % PALETTES.length;
  const [taller, garden] = [(seed >>> 9) % 2, !silent && seed % 3 === 0];
  const rand = random(tint * 7 + taller);
  const palette = PALETTES[tint];
  const dull = (color: number) => (silent ? mix(color, DUST, 0.5) : color);
  const wall = dull(palette.wall);
  const trim = dull(palette.trim);
  const roof = dull(palette.roof);
  const accent = silent ? mix(palette.accent, DUST, 0.45) : palette.accent;
  const width = { gable: 9, shop: 10, brick: 9, office: 10.5, loft: 11, tower: 10 }[shape];
  const depth = { gable: 8, shop: 8, brick: 8.5, office: 9, loft: 9, tower: 9 }[shape];
  const levels = Math.min({ gable: 2, shop: 2, brick: 3, office: 3, loft: 2, tower: 5 }[shape] + (size > 1 ? 1 : 0) + taller, 7);
  const floorHeight = 3;
  const height = levels * floorHeight + 0.5;
  const floors = Array.from({ length: levels }, (_, i) => i * floorHeight + 1);
  const front = depth / 2;
  const options = { frame: trim };

  const prims: Prim[] = [footing(width + 0.5, depth + 0.5, dull(0xa39c90)), box(0, 0, 0, width + 0.5, 0.25, depth + 0.5, dull(0xb8b1a4)), box(0, 0, 0, width, height, depth, wall)];
  if (shape === 'office' || shape === 'tower') {
    // Bandeaux vitrés
    for (const y of floors.slice(1)) {
      prims.push(box(0, y - 0.25, 0, width + 0.5, 2, depth + 0.5, trim));
      prims.push(box(0, y, 0, width + 0.5, 1.5, depth + 0.5, pick(LIGHTS, rand()), { glow: 'window' }));
      for (let x = -width / 2 + 1.25; x < width / 2; x += 2.5) prims.push(...[1, -1].map((s) => box(x, y - 0.25, (s * depth) / 2, 0.25, 2, 0.5, trim)));
      for (let z = -depth / 2 + 1.25; z < depth / 2; z += 2.5) prims.push(...[1, -1].map((s) => box((s * width) / 2, y - 0.25, z, 0.5, 2, 0.25, trim)));
    }
    prims.push(...pair(...windowAt(width / 2 - 2, 0.75, front, { ...options, width: 2, height: 1.5, light: LIGHTS[0] })));
    // Le rez-de-chaussée a ses fenêtres sur les autres côtés aussi.
    prims.push(...allSides(width, depth, [0.75], options, rand));
  } else {
    prims.push(...allSides(width, depth, floors, options, rand));
    if (shape !== 'shop') prims.push(...pair(...windowAt(width / 2 - 1.75, 1, front, { ...options, light: LIGHTS[1] })));
  }
  if (shape === 'shop') {
    prims.push(...pair(...windowAt(width / 2 - 2, 0.75, front, { ...options, width: 2.25, height: 1.75, light: LIGHTS[0] })));
    prims.push(...awning(width - 0.5, 3.35, front, accent));
  }
  if (shape === 'brick') for (const y of floors.slice(1)) prims.push(box(0, y - 0.75, 0, width + 0.25, 0.25, depth + 0.25, trim));

  let top = height;
  if (shape === 'gable') {
    prims.push(prism(0, height, 0, width + 1, 3, depth + 1.25, roof), box(width / 2 - 2, height + 0.75, -1.5, 1, 2.75, 1, dull(0xa8604a)));
    prims.push(...place(windowAt(0, height + 0.5, width / 2, { ...options, width: 0.75, height: 0.75, light: LIGHTS[2] }), 0, 0, 0, Math.PI / 2));
    top += 3;
  } else if (shape === 'loft') {
    for (const i of [-1, 0, 1]) prims.push(prism(i * (width / 3), height, 0, depth + 0.5, 1.75, width / 3, i ? roof : mix(roof, 0xffffff, 0.12), { turn: [0, Math.PI / 2, 0] }));
    top += 1.75;
  } else {
    prims.push(box(0, height, 0, width + 0.5, 0.25, depth + 0.5, trim), box(0, height + 0.25, 0, width + 0.5, 0.5, depth + 0.5, roof), box(0, height + 0.5, 0, width - 0.5, 0.3, depth - 0.5, dull(0x9a958c)));
    prims.push(box(-width / 4, height + 0.5, -1.5, 1.75, 1.25, 1.5, 0xc9ced4), cyl(-width / 4, height + 1.75, -1.5, 1, 0.25, 1, 0x7f8792));
    if (shape === 'tower') prims.push(cyl(width / 4, height + 0.5, -2, 0.25, 4, 0.25, 0x7f8792), ball(width / 4, height + 4.5, -2, 0.5, 0.5, 0.5, 0xff5a4a, { glow: 'light' }));
    top += 0.75;
  }

  prims.push(...door(front, accent));
  if (!silent) prims.push(...planter(-width / 2 + 1, front + 0.6, accent), ...planter(width / 2 - 1, front + 0.6, accent));
  const sign = { y: shape === 'shop' ? 4 : 2.85, z: front + 0.3, width: Math.min(width - 1, 7.5) };
  const hung = mount(prims, sign);
  if (silent) hung.model.push(...cobwebs(hung.model, width, height, hung.sign));
  return { key: `${shape}:${tint}:${levels}:${silent}`, garden: garden && shape !== 'gable' && shape !== 'loft' ? [width / 4, height + 0.5, 1] : undefined, ...hung, width, depth, accent, height: top };
}

export const ROOF_GARDEN: Model = [round(0, 0.1, 0, 2.2, 1, 1.4, 0x5f9d43), ball(0, 0.6, 0, 1.2, 1.1, 1.2, 0x78b552)];

export type ServiceId = 'home' | 'center' | 'hall' | 'post' | 'cafe' | 'workshop';

const ENVELOPE: Model = [
    box(0, 0, 0, 5, 3.25, 0.75, 0xfffaf0),
    box(-1.1, 1.7, 0.42, 3, 0.25, 0.12, 0xd9b26a, { turn: [0, 0, -0.62] }),
    box(1.1, 1.7, 0.42, 3, 0.25, 0.12, 0xd9b26a, { turn: [0, 0, 0.62] }),
    ball(0, 1.1, 0.42, 0.9, 0.9, 0.3, 0xd8433f),
];

const SERVICES: Readonly<Record<ServiceId, () => Omit<Building, 'key'>>> = {
  home() {
    const [w, d, h] = [10, 8, 3.5];
    const front = d / 2;
    const options = { frame: 0xffffff, light: 0xffd27a };
    return {
      width: w, depth: d, accent: 0x3f8f8a, height: 8, porch: 2.6, chimney: [0.5, h + 5.6, -2.2], sign: { y: 3, z: front + 1.7, width: 3.5 },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8a68e),
        box(0, 0, 0, w, h, d, 0xfbeed3),
        box(0, h, 0, w, 0.25, d, 0xffffff),
        prism(0, h + 0.25, 0, w + 1.5, 4, d + 2, 0xe8722a),
        // Deux oreilles sur le toit : la maison du renard
        ...pair(cone(3.4, h + 2.6, 0.3, 3, 4.2, 1.6, 0xe8722a, { turn: [0, 0, -0.16] }), cone(3.4, h + 2.8, 0.85, 1.6, 2.6, 0.9, 0xfff3e2, { turn: [0, 0, -0.16] }), cone(3.75, h + 5, 0.3, 1.4, 1.9, 1, 0x42291f, { turn: [0, 0, -0.16] })),
        prism(0, h + 0.25, 0, w + 0.1, 3.4, d - 0.4, 0xfbeed3),
        // Porche
        ...pair(box(1.75, 0, front + 1.4, 0.25, 2.75, 0.25, 0xffffff)),
        box(0, 2.75, front + 0.8, 4.25, 0.25, 1.75, 0x42291f),
        box(0, 0, front + 0.8, 4.25, 0.12, 1.75, 0xc79a63),
        ...door(front, 0x3f8f8a),
        ...pair(...windowAt(3.5, 1, front, options)),
        ...pair(...planter(3.5, front + 0.5, 0xff7d9c)),
        ...place([...windowAt(-1.75, 1, w / 2, options), ...windowAt(1.75, 1, w / 2, options), ...windowAt(0, h + 1, w / 2, { ...options, width: 1, height: 1 })], 0, 0, 0, Math.PI / 2),
        ...place([...windowAt(-1.75, 1, w / 2, options), ...windowAt(1.75, 1, w / 2, options), ...windowAt(0, h + 1, w / 2, { ...options, width: 1, height: 1 })], 0, 0, 0, -Math.PI / 2),
        ...place([...windowAt(-2.5, 1, front, options), ...windowAt(2.5, 1, front, options)], 0, 0, 0, Math.PI),
        box(0.5, h + 1.5, -2.2, 1.25, 3.7, 1.25, 0xa8604a), box(0.5, h + 5.2, -2.2, 1.5, 0.25, 1.5, 0x8a4a38),
      ],
    };
  },
  center() {
    const [w, d, h] = [16, 10, 6.5];
    const front = d / 2;
    const glass = { frame: 0xffffff, light: 0xffe0a3, width: 1.5, height: 3.5 };
    return {
      width: w, depth: d, accent: 0x2f9e8f, height: 12, porch: 2.4, sign: { y: 4.7, z: front + 2.1, width: 9 },
      emblem: {
        y: h + 0.8, z: 0, motion: 'bob',
        model: [
          round(0, 0, 0, 6, 3.5, 2.25, 0x9a5f35), box(0, 1.5, 1, 6, 0.3, 0.35, 0x6f4224), box(0, 1.25, 1.1, 0.8, 0.8, 0.35, 0xf2c14e),
          ...pair(box(1, 3.3, 0, 0.3, 1, 0.4, 0x6f4224)), box(0, 4.1, 0, 2.3, 0.35, 0.4, 0x6f4224),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0xf2f4f5), box(0, 0, 0, w + 0.5, 0.75, d + 0.5, 0x23796e),
        ...[3.75, 6.25].flatMap((x) => pair(...windowAt(x, 1.5, front, glass))),
        ...place([-6, -3, 0, 3, 6].flatMap((x) => windowAt(x, 1.5, front, glass)), 0, 0, 0, Math.PI),
        ...[1, -1].flatMap((s) => place([-3, 0, 3].flatMap((x) => windowAt(x, 1.5, w / 2, glass)), 0, 0, 0, (s * Math.PI) / 2)),
        box(0, h, 0, w + 0.5, 0.5, d + 0.5, 0x2f9e8f), box(0, h + 0.4, 0, w - 0.5, 0.2, d - 0.5, 0x9a958c),
        // Entrée : un cadre, deux portes vitrées et leurs barres, une imposte
        box(0, 0, front + 0.125, 5, 4, 0.75, 0x23796e),
        ...pair(box(1, 0, front + 0.25, 1.75, 2.75, 1, 0xffffff), box(1, 0.5, front + 0.25, 1.25, 2, 1, 0xffe0a3, { glow: 'window' }), box(0.375, 1, front + 0.875, 0.25, 1, 0.25, 0xf2c14e)),
        box(0, 3, front + 0.25, 3.75, 0.5, 1, 0xffe0a3, { glow: 'window' }),
        box(0, 0, front + 1.5, 4, 0.08, 1.5, 0x37414f),
        // Auvent
        box(0, 4, front + 1, 7, 0.5, 2.5, 0x2f9e8f), box(0, 4, front + 2.125, 7, 0.5, 0.25, 0xffffff), ...pair(cyl(3.1, 0, front + 1.9, 0.35, 4, 0.35, 0xffffff)),
      ],
    };
  },
  hall() {
    const [w, d, h] = [14, 9, 6];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0x7a4b2c, height: 16, porch: 2.6, sign: { y: 4.4, z: front + 2.2, width: 7 },
      model: [
        box(0, 0, 0, w + 0.5, 0.5, d + 0.5, 0xcfc6b4),
        box(0, 0, 0, w, h, d, 0xf3e6cd),
        ...[0, 1, 2].map((i) => box(0, 0, front + 0.6 + (2 - i) * 0.5, 9, 0.18 * (i + 1), 1.2, 0xe2dac9)),
        ...[-3.75, -1.9, 1.9, 3.75].map((x) => cyl(x, 0.3, front + 1.25, 0.65, 4.5, 0.65, 0xffffff)),
        box(0, 4.75, front + 1, 9, 1, 2, 0xffffff),
        prism(0, 5.75, front + 1, 2.2, 1.75, 9.5, 0x4f7f8f, { turn: [0, Math.PI / 2, 0] }),
        ...pair(...windowAt(5.75, 1.25, front, { frame: 0xffffff, light: 0xffd27a, height: 2.5 })),
        ...allSides(w, d, [1.5], { frame: 0xffffff, height: 2.25 }, random(4)),
        box(0, h, 0, w + 0.5, 0.5, d + 0.5, 0xffffff),
        prism(0, h + 0.5, 0, w, 2.5, d, 0x4f7f8f),
        // Beffroi
        box(0, h, -0.5, 3.5, 6, 3.5, 0xf3e6cd),
        box(0, h + 6, -0.5, 4, 0.5, 4, 0xffffff),
        cone(0, h + 6.5, -0.5, 4.6, 3.25, 4.6, 0x4f7f8f, { turn: [0, Math.PI / 4, 0] }),
        ...[0, 1, 2, 3].flatMap((i) => place([
          cyl(0, 0, 0, 2.25, 0.3, 2.25, 0xfffdf5, { turn: [Math.PI / 2, 0, 0]}),
        ].map((p) => ({ ...p, at: [0, h + 4.25, 1.75] as const })), 0, 0, -0.5, (i * Math.PI) / 2)),
        ...door(front, 0x7a4b2c, 0, 0.5),
      ],
    };
  },
  post() {
    const [w, d, h] = [12, 8, 4.5];
    const front = d / 2;
    const options = { frame: 0xffffff, light: 0xffd27a };
    return {
      width: w, depth: d, accent: 0x2f5fa8, height: 9, sign: { y: 2.9, z: front + 0.3, width: 6 },
      emblem: { model: ENVELOPE, y: h + 0.7, z: 0, motion: 'sway' },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0xf6c744),
        box(0, 0, 0, w + 0.1, 1, d + 0.1, 0x2f5fa8),
        ...allSides(w, d, [1.25], { frame: 0xffffff }, random(8)),
        ...pair(...windowAt(4, 1.25, front, { ...options, width: 2 })),
        box(0, h, 0, w + 0.75, 0.5, d + 0.75, 0x2f5fa8),
        box(0, h + 0.4, 0, w - 0.25, 0.2, d - 0.25, 0x9a958c),
        ...door(front, 0x2f5fa8),
      ],
    };
  },
  cafe() {
    const [w, d, h] = [10, 8, 4];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0x4a7f6a, height: 8.5, chimney: [-3.5, h + 3.6, -2.5], sign: { y: 4.05, z: front + 0.4, width: 5 },
      emblem: {
        y: h + 1.85, z: 0, motion: 'sway',
        model: [
          cyl(0, 0, 0, 4.25, 0.3, 4.25, 0xf3e0d0), cyl(0, 0.1, 0, 2.5, 2.5, 2.5, 0xffffff, { taper: 1.3 }), cyl(0, 2.4, 0, 2.8, 0.25, 2.8, 0x5b3422),
          box(1.9, 0.8, 0, 0.9, 0.35, 0.5, 0xffffff), box(1.9, 1.9, 0, 0.9, 0.35, 0.5, 0xffffff), box(2.3, 0.8, 0, 0.35, 1.4, 0.5, 0xffffff),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8a68e),
        box(0, 0, 0, w, h + 1, d, 0x8a5a48),
        ...allSides(w, d, [1.25], { frame: 0xfdf1dc }, random(12)),
        ...pair(...windowAt(3.25, 0.75, front, { frame: 0xfdf1dc, light: 0xffd27a, width: 2.25, height: 1.75 })),
        ...awning(w - 0.5, 3.4, front, 0xe0705f),
        box(0, h + 1, 0, w + 0.5, 0.5, d + 0.5, 0xfdf1dc),
        box(0, h + 1.4, 0, w - 0.25, 0.2, d - 0.25, 0x9a958c),
        box(-3.5, h + 1.5, -2.5, 0.75, 1.75, 0.75, 0xa8604a), box(-3.5, h + 3.25, -2.5, 1, 0.25, 1, 0x6b3f33),
        ...door(front, 0x4a7f6a),
      ],
    };
  },
  workshop() {
    const [w, d, h] = [11, 8, 4.5];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0xf2a03d, height: 9.5, sign: { y: 2.9, z: front + 0.3, width: 5.5 },
      emblem: {
        y: h + 3.6, z: 1.2, motion: 'spin',
        model: [
          cyl(0, -0.3, 0, 3.2, 0.6, 3.2, 0xf2a03d, { turn: [Math.PI / 2, 0, 0] }),
          ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(Math.cos((i * Math.PI) / 4) * 1.8, Math.sin((i * Math.PI) / 4) * 1.8 - 0.35, 0, 0.7, 0.7, 0.6, 0xf2a03d, { turn: [0, 0, (i * Math.PI) / 4] })),
          cyl(0, -0.33, 0, 1.2, 0.66, 1.2, 0x4b5f70, { turn: [Math.PI / 2, 0, 0] }),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0x7ca0b5),
        ...allSides(w, d, [1.25], { frame: 0xe9eef2 }, random(16)),
        box(3.25, 0, front - 0.1, 3, 3, 0.35, 0xdfe5ea), ...[0.5, 1.25, 2].map((y) => box(3.25, y, front - 0.05, 3, 0.15, 0.4, 0xb5bfc9)),
        ...windowAt(-3.5, 1, front, { frame: 0xe9eef2, light: 0xffd27a, width: 2 }),
        ...[-1, 0, 1].map((i) => prism(i * (w / 3), h, 0, d + 0.5, 1.75, w / 3, i ? 0x4b5f70 : 0x5b7184, { turn: [0, Math.PI / 2, 0] })),
        ...door(front, 0xf2a03d, -0.75),
      ],
    };
  },
};

export const serviceBuilding = (id: ServiceId): Building => ({ ...SERVICES[id](), key: `service:${id}` });

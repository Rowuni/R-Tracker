import type { Brand } from '../brands';
import { ball, box, cyl, mix, pair, pick, place, prism, random, round, type Model, type Prim } from '../core/model';
import type { Industry } from '../industries';
import type { District } from '../world/layout';
import { brandBuilding } from './brand-buildings';
import { DUST, cobwebs, mount } from './building-finish';
import { LIGHTS, allSides, awning, door, footing, planter, windowAt, type Building } from './building-parts';
import { industryBuilding } from './industry-buildings';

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

type Shape = 'gable' | 'shop' | 'brick' | 'office' | 'loft' | 'tower';

interface CompanySpec {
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

/** Largeur, profondeur et étages de base de chaque forme. */
const FRAMES: Readonly<Record<Shape, { width: number; depth: number; levels: number }>> = {
  gable: { width: 9, depth: 8, levels: 2 },
  shop: { width: 10, depth: 8, levels: 2 },
  brick: { width: 9, depth: 8.5, levels: 3 },
  office: { width: 10.5, depth: 9, levels: 3 },
  loft: { width: 11, depth: 9, levels: 2 },
  tower: { width: 10, depth: 9, levels: 5 },
};
const FLOOR = 3;
const MAX_LEVELS = 7;

interface Paint {
  wall: number;
  trim: number;
  roof: number;
  accent: number;
  /** Ternit une couleur si l'entreprise n'a jamais répondu. */
  dull: (color: number) => number;
}

/** Ce dont chaque partie de l'immeuble a besoin. */
interface Plan extends Paint {
  shape: Shape;
  width: number;
  depth: number;
  height: number;
  /** Bas des fenêtres de chaque étage. */
  floors: readonly number[];
  rand: () => number;
}

function paintOf(tint: number, silent: boolean): Paint {
  const { wall, trim, roof, accent } = PALETTES[tint];
  const dull = (color: number) => (silent ? mix(color, DUST, 0.5) : color);
  return { wall: dull(wall), trim: dull(trim), roof: dull(roof), accent: silent ? mix(accent, DUST, 0.45) : accent, dull };
}

/** Étages en bandeaux vitrés, sur un rez-de-chaussée à fenêtres. */
function glassFloors({ width, depth, floors, trim, rand }: Plan): Prim[] {
  const bands = floors.slice(1).flatMap((y) => {
    const prims = [box(0, y - 0.25, 0, width + 0.5, 2, depth + 0.5, trim), box(0, y, 0, width + 0.5, 1.5, depth + 0.5, pick(LIGHTS, rand()), { glow: 'window' })];
    for (let x = -width / 2 + 1.25; x < width / 2; x += 2.5) prims.push(...[1, -1].map((s) => box(x, y - 0.25, (s * depth) / 2, 0.25, 2, 0.5, trim)));
    for (let z = -depth / 2 + 1.25; z < depth / 2; z += 2.5) prims.push(...[1, -1].map((s) => box((s * width) / 2, y - 0.25, z, 0.5, 2, 0.25, trim)));
    return prims;
  });
  return [...bands, ...pair(...windowAt(width / 2 - 2, 0.75, depth / 2, { frame: trim, width: 2, height: 1.5, light: LIGHTS[0] })), ...allSides(width, depth, [0.75], { frame: trim }, rand)];
}

function walls(plan: Plan): Prim[] {
  const { shape, width, depth, floors, trim, accent, rand } = plan;
  if (shape === 'office' || shape === 'tower') return glassFloors(plan);
  const front = depth / 2;
  const prims = allSides(width, depth, floors, { frame: trim }, rand);
  if (shape === 'shop') prims.push(...pair(...windowAt(width / 2 - 2, 0.75, front, { frame: trim, width: 2.25, height: 1.75, light: LIGHTS[0] })), ...awning(width - 0.5, 3.35, front, accent));
  else prims.push(...pair(...windowAt(width / 2 - 1.75, 1, front, { frame: trim, light: LIGHTS[1] })));
  if (shape === 'brick') prims.push(...floors.slice(1).map((y) => box(0, y - 0.75, 0, width + 0.25, 0.25, depth + 0.25, trim)));
  return prims;
}

/** Le toit, et ce qu'il ajoute à la hauteur. */
function roofing({ shape, width, depth, height, trim, roof, dull }: Plan): { prims: Prim[]; rise: number } {
  if (shape === 'gable') {
    return { rise: 3, prims: [
      prism(0, height, 0, width + 1, 3, depth + 1.25, roof), box(width / 2 - 2, height + 0.75, -1.5, 1, 2.75, 1, dull(0xa8604a)),
      ...place(windowAt(0, height + 0.5, width / 2, { frame: trim, width: 0.75, height: 0.75, light: LIGHTS[2] }), 0, 0, 0, Math.PI / 2),
    ] };
  }
  if (shape === 'loft') return { rise: 1.75, prims: [-1, 0, 1].map((i) => prism(i * (width / 3), height, 0, depth + 0.5, 1.75, width / 3, i ? roof : mix(roof, 0xffffff, 0.12), { turn: [0, Math.PI / 2, 0] })) };
  const antenna = shape === 'tower' ? [cyl(width / 4, height + 0.5, -2, 0.25, 4, 0.25, 0x7f8792), ball(width / 4, height + 4.5, -2, 0.5, 0.5, 0.5, 0xff5a4a, { glow: 'light' })] : [];
  return { rise: 0.75, prims: [
    box(0, height, 0, width + 0.5, 0.25, depth + 0.5, trim), box(0, height + 0.25, 0, width + 0.5, 0.5, depth + 0.5, roof), box(0, height + 0.5, 0, width - 0.5, 0.3, depth - 0.5, dull(0x9a958c)),
    box(-width / 4, height + 0.5, -1.5, 1.75, 1.25, 1.5, 0xc9ced4), cyl(-width / 4, height + 1.75, -1.5, 1, 0.25, 1, 0x7f8792), ...antenna,
  ] };
}

/** Immeuble d'une entreprise sans secteur connu. */
function plainBuilding(spec: CompanySpec): Building {
  const { seed, size, silent = false } = spec;
  const shape = shapeOf(spec);
  // Des milliers d'entreprises, mais quelques dizaines de volumes : chacun n'est taillé qu'une fois.
  const tint = (seed >>> 5) % PALETTES.length;
  const taller = (seed >>> 9) % 2;
  const { width, depth, levels: base } = FRAMES[shape];
  const levels = Math.min(base + (size > 1 ? 1 : 0) + taller, MAX_LEVELS);
  const height = levels * FLOOR + 0.5;
  const front = depth / 2;
  const plan: Plan = { ...paintOf(tint, silent), shape, width, depth, height, floors: Array.from({ length: levels }, (_, i) => i * FLOOR + 1), rand: random(tint * 7 + taller) };
  const { accent, dull, wall } = plan;
  const { prims: roof, rise } = roofing(plan);
  const hung = mount([
    footing(width + 0.5, depth + 0.5, dull(0xa39c90)), box(0, 0, 0, width + 0.5, 0.25, depth + 0.5, dull(0xb8b1a4)), box(0, 0, 0, width, height, depth, wall),
    ...walls(plan), ...roof, ...door(front, accent),
    ...(silent ? [] : [...planter(-width / 2 + 1, front + 0.6, accent), ...planter(width / 2 - 1, front + 0.6, accent)]),
  ], { y: shape === 'shop' ? 4 : 2.85, z: front + 0.3, width: Math.min(width - 1, 7.5) });
  if (silent) hung.model.push(...cobwebs(hung.model, width, height, hung.sign));
  const planted = !silent && seed % 3 === 0 && shape !== 'gable' && shape !== 'loft';
  return { key: `${shape}:${tint}:${levels}:${silent}`, garden: planted ? [width / 4, height + 0.5, 1] : undefined, ...hung, width, depth, accent, height: height + rise };
}

/** Immeuble d'une entreprise, fleuri, ou couvert de poussière si elle n'a jamais répondu. */
export function companyBuilding(spec: CompanySpec): Building {
  if (spec.brand) return brandBuilding(spec.brand, spec);
  return spec.industry ? industryBuilding(spec.industry, spec) : plainBuilding(spec);
}

export const ROOF_GARDEN: Model = [round(0, 0.1, 0, 2.2, 1, 1.4, 0x5f9d43), ball(0, 0.6, 0, 1.2, 1.1, 1.2, 0x78b552)];

import type { Company } from '../../companies';
import { iconOn, iconSize, type IconId } from '../../core/bitmap';
import type { KitOptions } from '../../core/kit';
import { ball, box, cyl, mix, seedOf, type Model } from '../../core/model';
import type { Building } from '../../models/building-parts';
import { thresholdOf } from '../../models/building-finish';
import { companyBuilding } from '../../models/buildings';
import type { Lot } from '../layout';
import { PROP } from '../recipes';
import type { Recipe } from '../sectors';

const BUILDING_OPTIONS: KitOptions = { voxel: 0.25 };
/** Colonnes, fusée ou quais : un bâtiment de secteur a des recoins où l'on passe, mais cinq blocs suffisent à le dire. */
export const COMPANY: KitOptions = { voxel: 0.25, precise: true, blocks: 5 };

export const BALLOONS: Model = [[-0.7, 3, 0xff6b6b], [0, 3.6, 0x8b5cf6], [0.7, 3.1, 0x5bd1b0]].flatMap(([x, y, color]) => [
  cyl(x / 2, 0, 0, 0.05, y, 0.05, 0xffffff, { turn: [0, 0, -x * 0.22] }),
  ball(x, y, 0, 0.85, 1, 0.85, color),
]);
/** Pancarte au-dessus d'un toit : la couleur de la colonne, le dessin de l'étape. */
export const boardOf = (icon: IconId, tone: number): Model => [
  box(0, 0.9, 0, 3.375, 3.375, 0.375, tone, { glow: 'light' }), box(0, 0.5625, 0, 1.6875, 0.375, 0.375, tone, { glow: 'light' }), box(0, 0.1875, 0, 0.9375, 0.375, 0.375, tone, { glow: 'light' }), box(0, 0, 0, 0.1875, 0.1875, 0.375, tone, { glow: 'light' }),
  box(0, 1.275, 0.1875, 2.625, 2.625, 0.1875, 0xfffaf0, { glow: 'light' }),
  ...iconOn(icon, 0.1875, 0, 2.5875 - (iconSize(icon).height * 0.1875) / 2, 0.375, { depth: 1, glow: 'light' }),
];
/** Du mur au bord du trottoir, en mètres. */
const PAVEMENT = 1;
/** Dalle entre la façade et le trottoir : sans elle, l'herbe se voit devant la porte. */
export const DOORSTONE: Model = [box(0, -0.6, PAVEMENT / 2, 2.5, 0.67, PAVEMENT, 0xd8d0c0)];
/** Tapis de la même couleur, du seuil au bord du trottoir. */
export const CARPET_DEPTH = 1.75;
export const carpet = (tone: number): Model => [box(0, -0.25, 0, 2.5, 0.375, CARPET_DEPTH, mix(tone, 0x2b3347, 0.25)), box(0, -0.25, 0, 2, 0.4, CARPET_DEPTH - 0.5, tone)];

/** Du mur au bord du tapis : après la dalle et le seuil, qu'il recouvrirait de travers dans une rue en pente. */
export const carpetStart = (building: Building): number => Math.max(PAVEMENT, thresholdOf(building)) + 0.1;

const sizeOf = ({ applications, rejected, abandoned }: Company): number => applications.length + rejected.length + abandoned.length;

/** Une clé sur un piquet : le terrain attend son entreprise. */
export const FOR_RENT: Recipe = { key: 'for-rent', options: PROP, solid: [0.3, 1.8], model: [
  box(0, 0, 0, 0.18, 1.1, 0.18, 0x7a5236), box(0, 0.9, 0.05, 1.7, 1.1, 0.14, 0xf5ead2), box(0, 0.8, 0, 1.9, 1.3, 0.12, 0x7a5236),
  ...iconOn('key', 0.125, 0, 1.12, 0.18),
] };
/** Ce qui change l'allure d'un bâtiment. */
export const signatureOf = (company: Company): string => `${company.key}|${company.name}|${company.phase}|${company.tone}|${Math.min(sizeOf(company), 4)}|${company.silent}|${company.industry}|${company.brand?.id}`;

/** Un bâtiment, et la finesse de ses obstacles. */
export interface Design {
  building: Building;
  options: KitOptions;
  key: string;
}

export function designOf({ district }: Lot, company: Company): Design {
  const { key, silent, industry, brand } = company;
  const building = companyBuilding({ seed: seedOf(key), silent, size: Math.max(1, sizeOf(company)), district, industry, brand });
  return { building, options: industry ? COMPANY : BUILDING_OPTIONS, key: `company:${building.key}` };
}

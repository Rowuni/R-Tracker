import { ISLAND_COMPANIES, ISLAND_PARTS } from '@shared/trials';
import type { ServiceId } from '../models/services';
import { FRONT, PLAZA, ROAD, SLOT, type Point, type Rect } from './measures';
import type { Lot } from './plan';

/** L'île d'essai, où tout ce que le jeu dessine est posé à la suite. Seulement dans sa base d'essai. */
export interface Lab {
  ground: Rect;
  avenue: Rect;
  plaza: Point;
  services: readonly (Point & { id: ServiceId; yaw: number })[];
  lots: readonly Lot[];
  /** Personnages, véhicules et décors, derrière les immeubles du sud. */
  field: Rect;
}

export const LAB_LOTS = 2_000_000;
/** Terrains laissés libres : un par sorte d'espace vert. */
export const LAB_GREENS = 7;
/** Assez loin pour que la ville disparaisse dans le brouillard. */
const AWAY = 460;
const SERVICES: readonly ServiceId[] = ['hall', 'center', 'cafe', 'post', 'home', 'workshop'];
const SERVICE_SLOT = 20;
/** Du milieu de la place au premier terrain. */
const START = 32;
/** Au sud, les secteurs et les immeubles ordinaires ; au nord, les entreprises connues, puis les espaces verts. */
const SOUTH = ISLAND_PARTS.sectors.length + ISLAND_PARTS.plain.length;
const TOTAL = ISLAND_COMPANIES.length + LAB_GREENS;
/** Bureaux, atelier et tour ne se bâtissent que dans un quartier d'affaires. */
const isBusiness = (index: number): boolean => index >= ISLAND_PARTS.sectors.length + 3 && index < ISLAND_PARTS.sectors.length + 6;

export function labBeside(east: number): Lab {
  const plaza = { x: Math.round(east) + AWAY, z: 0 };
  const north = START + SERVICES.length * SERVICE_SLOT;
  const end = Math.max(START + SOUTH * SLOT, north + (TOTAL - SOUTH) * SLOT);
  const lots = Array.from({ length: TOTAL }, (_, i): Lot => {
    const south = i < SOUTH;
    const along = (south ? START + i * SLOT : north + (i - SOUTH) * SLOT) + SLOT / 2;
    return { index: LAB_LOTS + i, x: plaza.x + along, z: south ? FRONT : -FRONT, yaw: south ? Math.PI : 0, district: isBusiness(i) ? 'business' : 'old', street: 0, at: (i - SOUTH) * SLOT, side: 1 };
  });
  return {
    plaza, lots,
    ground: { x: plaza.x + (end - 30) / 2, z: 55, w: end + 60, d: 200 },
    avenue: { x: plaza.x + (PLAZA + end) / 2, z: 0, w: end - PLAZA, d: ROAD },
    services: SERVICES.map((id, i) => ({ id, x: plaza.x + START + (i + 0.5) * SERVICE_SLOT, z: -FRONT, yaw: 0 })),
    field: { x: plaza.x + 130, z: 96, w: 320, d: 110 },
  };
}

export const labAddresses = (companies: readonly { key: string; name: string }[]): Record<string, number> =>
  Object.fromEntries(companies.flatMap(({ key, name }) => { const i = ISLAND_COMPANIES.indexOf(name); return i === -1 ? [] : [[key, LAB_LOTS + i]]; }));

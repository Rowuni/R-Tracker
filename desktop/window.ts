import { z } from 'zod';

/** Même origine que l'interface servie : le reste s'ouvre dans le navigateur. */
export function isAppUrl(target: string, base: string): boolean {
  if (!URL.canParse(target)) return false;
  return new URL(target).origin === new URL(base).origin;
}

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** Lien confié au système. Les autres protocoles (file:, ms-settings:…) pourraient lancer un programme. */
export function externalUrl(target: string): string | null {
  if (!URL.canParse(target)) return null;
  const url = new URL(target);
  return EXTERNAL_PROTOCOLS.has(url.protocol) ? url.href : null;
}

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Bounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized: boolean;
}

export const MIN_SIZE = { width: 420, height: 500 } as const;
export const DEFAULT_BOUNDS: Readonly<Bounds> = { width: 1280, height: 860, maximized: false };

const savedSchema = z.object({
  x: z.number().int().optional(),
  y: z.number().int().optional(),
  width: z.number().int().min(MIN_SIZE.width),
  height: z.number().int().min(MIN_SIZE.height),
  maximized: z.boolean().optional(),
});

/** Assez de barre de titre visible pour attraper la fenêtre. */
const GRIP = 80;

function reachable(x: number, y: number, width: number, area: Area): boolean {
  const overlap = Math.min(x + width, area.x + area.width) - Math.max(x, area.x);
  return overlap >= GRIP && y >= area.y && y <= area.y + area.height - GRIP;
}

/** Taille enregistrée, ramenée aux écrans branchés. */
export function restoreBounds(saved: unknown, areas: readonly Area[]): Bounds {
  const parsed = savedSchema.safeParse(saved);
  if (!parsed.success) return { ...DEFAULT_BOUNDS };
  const { x, y, maximized = false } = parsed.data;
  const width = Math.min(parsed.data.width, Math.max(...areas.map((a) => a.width), MIN_SIZE.width));
  const height = Math.min(parsed.data.height, Math.max(...areas.map((a) => a.height), MIN_SIZE.height));
  const placed = x !== undefined && y !== undefined && areas.some((area) => reachable(x, y, width, area));
  return placed ? { x, y, width, height, maximized } : { width, height, maximized };
}

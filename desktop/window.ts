import { z } from 'zod';
import { CLIENT_HEADER } from '../shared/http';

/** Même origine que l'interface servie : le reste s'ouvre dans le navigateur. */
export function isAppUrl(target: string, base: string): boolean {
  if (!URL.canParse(target)) return false;
  return new URL(target).origin === new URL(base).origin;
}

/**
 * Ajouté par le processus principal aux requêtes de la fenêtre : le code de la page ne connaît
 * jamais le jeton, et lui seul ouvre l'API (server/auth.ts).
 */
export function withApiToken(target: string, headers: Record<string, string>, base: string, token: string): Record<string, string> {
  if (!isAppUrl(target, base)) return headers;
  const others = Object.entries(headers).filter(([name]) => name.toLowerCase() !== CLIENT_HEADER);
  return { ...Object.fromEntries(others), [CLIENT_HEADER]: token };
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

/** Hauteur de la barre de titre dessinée par l'interface (src/components/layout/title-bar.tsx). */
export const TITLE_BAR_HEIGHT = 36;

export interface TitleBarColors {
  color: string;
  symbolColor: string;
}

const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;

/**
 * Boutons de la fenêtre (Windows, Linux) assortis au fond de l'interface, que la page annonce
 * dans <meta name="theme-color">.
 */
export function titleBarColors(themeColor: string | null): TitleBarColors | null {
  if (themeColor === null || !HEX_COLOR.test(themeColor)) return null;
  const digits = themeColor.slice(1).toLowerCase();
  const hex = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  // Luminance perçue (Rec. 601) : assez précise pour choisir entre symboles clairs et foncés.
  const light = 0.299 * r + 0.587 * g + 0.114 * b > 140;
  return { color: `#${hex}`, symbolColor: light ? '#3f3f46' : '#e4e4e7' };
}

import type { Point } from './core/nav';

/** Où le vent a posé une offre à trier. */
export const HIDEOUT_KINDS = ['poster', 'scroll', 'bottle'] as const;
export type HideoutKind = (typeof HIDEOUT_KINDS)[number];
/** Une étoile filante tombe la nuit, là où est le renard : elle n'a pas de cachette. */
export type OfferKind = HideoutKind | 'star';

export interface Hideout extends Point {
  kind: HideoutKind;
  yaw: number;
}

/** Offres cachées en même temps : assez pour en croiser, trop peu pour remplacer le panneau du centre d'emploi. */
export const HIDDEN = 6;
/** Secondes de jeu avant que le vent ne tourne : au prochain changement de lieu, d'autres offres se cachent ailleurs. */
export const WIND = 10 * 60;
/** Une nouvelle offre ne surgit pas sous le museau du renard. */
const AWAY = 45;

interface Search {
  /** Cachette de chaque offre déjà en place. */
  before: ReadonlyMap<string, number>;
  /** Quand chaque cachette a servi pour la dernière fois : les plus anciennes se reprennent d'abord. */
  used: ReadonlyMap<number, number>;
  player: Point;
}

/**
 * Cachette de chaque offre. Celles qui y sont déjà ne bougent pas ; les places libres vont aux premières de `waiting`.
 * S'il y en a plusieurs, une reste de côté pour l'étoile filante.
 */
export function hideOffers(waiting: readonly string[], hideouts: readonly Hideout[], { before, used, player }: Search): Map<string, number> {
  const known = new Set(waiting);
  const places = new Map([...before].filter(([id, index]) => known.has(id) && index < hideouts.length));
  const taken = new Set(places.values());
  const close = (index: number): number => Number(Math.hypot(hideouts[index].x - player.x, hideouts[index].z - player.z) < AWAY);
  const last = (index: number): number => used.get(index) ?? -1;
  const free = hideouts.map((_, index) => index).filter((index) => !taken.has(index)).sort((a, b) => close(a) - close(b) || last(a) - last(b) || a - b);
  const limit = Math.min(HIDDEN, Math.max(1, waiting.length - 1));
  for (const id of waiting) {
    if (places.size >= limit || free.length === 0) break;
    if (!places.has(id)) places.set(id, free.shift()!);
  }
  return places;
}

/** Celles que l'on a le moins vues d'abord ; à égalité, l'ordre de départ. */
export const leastSeen = (waiting: readonly string[], seen: ReadonlyMap<string, number>): string[] => waiting.toSorted((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0));

/** Une cachette de chaque sorte à tour de rôle : les premières prises sont variées. */
export function alternate(groups: readonly (readonly Hideout[])[]): Hideout[] {
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, i) => groups.flatMap((group) => group.slice(i, i + 1))).flat();
}

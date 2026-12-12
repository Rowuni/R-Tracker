/** Borne haute "propre" d'un axe : paire jusqu'à 10 (min 4), puis multiple de 10. */
export function niceMax(value: number): number {
  if (value <= 4) return 4;
  if (value <= 10) return Math.ceil(value / 2) * 2;
  return Math.ceil(value / 10) * 10;
}

/** Part d'un total, arrondie au pourcent (0 si le total est nul). */
export function share(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

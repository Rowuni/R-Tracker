/** Pendant une étape où il faut agir, la visite ne laisse toucher que ce qu'elle montre. */
export interface GuardedKey {
  key: string;
  /** Ctrl ou Cmd. */
  mod: boolean;
  inCard: boolean;
  inZone: boolean;
  typing: boolean;
  onControl: boolean;
  allowNew: boolean;
}

export function blocksKey({ key, mod, inCard, inZone, typing, onControl, allowNew }: GuardedKey): boolean {
  const lower = key.toLowerCase();
  if (mod) return lower === 'k';
  if (inCard) return false;
  if (key === 'Escape') return true;
  if (!typing && (key === '/' || (lower === 'n' && !allowNew))) return true;
  return (key === 'Enter' || key === ' ') && onControl && !inZone;
}

import { useSyncExternalStore } from 'react';

let playing = false;
const listeners = new Set<() => void>();

/** Le jeu est affiché : les annonces de R-Tracker prennent son apparence. */
export function setPlaying(value: boolean): void {
  playing = value;
  listeners.forEach((listener) => listener());
}

export const usePlaying = (): boolean => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
}, () => playing);

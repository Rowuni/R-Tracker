import { useCallback, useState } from 'react';
import type { Layer } from './layers';

export interface Layers {
  list: readonly Layer[];
  top: Layer | undefined;
  /** Fenêtre refermée en dernier, tant que rien d'autre ne s'ouvre : la visite attend ce geste. */
  closed: string | null;
  push: (layer: Layer) => void;
  pop: () => void;
  /** Remplace toute la pile ; sans rien : ferme tout. */
  reset: (...layers: Layer[]) => void;
  close: (kind: Layer['kind']) => void;
  patch: (index: number, patch: Partial<Layer>) => void;
}

/** `keep` : faux pour une fenêtre qui n'a plus rien à montrer ; elle se referme au lieu de rester vide. */
export function useLayers(first: readonly Layer[], keep: (layer: Layer) => boolean): Layers {
  const [list, setList] = useState(first);
  const [closed, setClosed] = useState<string | null>(null);
  const top = list.at(-1);
  const last = top?.kind ?? null;
  const [before, setBefore] = useState(last);
  if (last !== before) {
    setBefore(last);
    setClosed(last === null ? before : null);
  }
  if (!list.every(keep)) setList(list.filter(keep));
  return {
    list, top, closed,
    push: useCallback((layer) => setList((layers) => [...layers, layer]), []),
    pop: useCallback(() => setList((layers) => layers.slice(0, -1)), []),
    reset: useCallback((...layers) => setList(layers), []),
    close: useCallback((kind) => setList((layers) => layers.filter((layer) => layer.kind !== kind)), []),
    patch: useCallback((index, patch) => setList((layers) => layers.map((layer, i) => (i === index ? { ...layer, ...patch } as Layer : layer))), []),
  };
}

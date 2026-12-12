import { useSyncExternalStore } from 'react';

/**
 * Fenêtres qu'on ouvre depuis n'importe où (palette de commandes, tableau de bord, fiche…). Leur état vit ici,
 * séparé des fenêtres elles-mêmes : celles-ci ne sont chargées qu'à leur première ouverture.
 */
function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    set(next: T): void {
      value = next;
      listeners.forEach((listener) => listener());
    },
    use: (): T => useSyncExternalStore(subscribe, () => value),
  };
}

const tutorial = createStore(false);
export const openTutorial = (): void => tutorial.set(true);
export const closeTutorial = (): void => tutorial.set(false);
export const useTutorialOpen = tutorial.use;

const newSearch = createStore(false);
export const openNewSearch = (): void => newSearch.set(true);
export const closeNewSearch = (): void => newSearch.set(false);
export const useNewSearchOpen = newSearch.use;


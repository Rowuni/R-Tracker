import { useSyncExternalStore } from 'react';

/** État séparé des fenêtres, chargées seulement à leur première ouverture. */
function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    get: (): T => value,
    set(next: T): void {
      value = next;
      listeners.forEach((listener) => listener());
    },
    use: (): T => useSyncExternalStore(subscribe, () => value),
  };
}

const tutorial = createStore(false);
/** Seules ces candidatures peuvent être supprimées en quittant la visite. */
const tourCreated = createStore<readonly string[]>([]);

export const openTutorial = (): void => {
  if (!tutorial.get()) tourCreated.set([]);
  tutorial.set(true);
};
export const closeTutorial = (): void => tutorial.set(false);
export const useTutorialOpen = tutorial.use;

/** Appelé par le formulaire : une offre arrivée d'ailleurs (IA, extension) n'est pas retenue. */
export const addTourApplication = (id: string): void => {
  if (tutorial.get()) tourCreated.set([...tourCreated.get(), id]);
};
export const tourApplicationIds = tourCreated.get;
export const useTourApplicationIds = tourCreated.use;

const newSearch = createStore(false);
export const openNewSearch = (): void => newSearch.set(true);
export const closeNewSearch = (): void => newSearch.set(false);
export const useNewSearchOpen = newSearch.use;

const call = createStore(false);
export const openCall = (): void => call.set(true);
export const closeCall = (): void => call.set(false);
export const useCallOpen = call.use;

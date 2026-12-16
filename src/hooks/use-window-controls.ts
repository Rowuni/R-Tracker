import { useSyncExternalStore } from 'react';

/** API « Window Controls Overlay », absente des types du DOM de TypeScript. */
interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
}

function controls(): WindowControlsOverlay | undefined {
  return (navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlay }).windowControlsOverlay;
}

function subscribe(onChange: () => void): () => void {
  const overlay = controls();
  overlay?.addEventListener('geometrychange', onChange);
  return () => overlay?.removeEventListener('geometrychange', onChange);
}

const visible = () => controls()?.visible ?? false;

/**
 * Vrai dans l'application de bureau, qui laisse l'interface dessiner la barre de titre autour
 * des boutons de la fenêtre. Faux dans un navigateur et en plein écran.
 */
export function useWindowControls(): boolean {
  return useSyncExternalStore(subscribe, visible, () => false);
}

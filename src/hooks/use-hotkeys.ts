import { useEffect, useEffectEvent } from 'react';

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Une fenêtre ou un menu est ouvert : les raccourcis de la page lui laissent les touches. La bulle de la visite guidée n'en est pas une. */
export function isLayerOpen(): boolean {
  return document.querySelector('[role="dialog"]:not([data-tour-card]), [role="menu"]') !== null;
}

/** Écoute le clavier sur toute la page : l'écouteur est posé une fois, le gestionnaire voit toujours les valeurs à jour. */
export function useWindowKeydown(handler: (e: KeyboardEvent) => void): void {
  const onKeyDown = useEffectEvent(handler);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}

interface Hotkeys {
  onPalette: () => void;
  onNew: () => void;
}

/** Ctrl/Cmd+K ou / : palette de commandes ; N : nouvelle candidature. */
export function useGlobalHotkeys({ onPalette, onNew }: Hotkeys): void {
  useWindowKeydown((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      onPalette();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    if (isLayerOpen()) return;
    if (e.key === '/') {
      e.preventDefault();
      onPalette();
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      onNew();
    }
  });
}

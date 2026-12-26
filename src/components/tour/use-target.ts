import { useEffect, useEffectEvent, useState } from 'react';
import { flushSync } from 'react-dom';
import type { TargetBox } from '@/lib/tour-position';

/** Le temps qu'une page ou la fiche s'affiche, la surbrillance reste où elle était. */
const SETTLE_MS = 600;

/** Le menu existe en double (barre latérale et mobile). */
function findTarget(selector: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

const sameBox = (a: TargetBox | null, b: TargetBox | null) =>
  a === b || (a !== null && b !== null && Math.abs(a.top - b.top) < 1 && Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1);

function reveal(element: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
  // Trop haute pour tenir, mais son début est à l'écran : défiler ferait croire à un changement de page.
  if (rect.height > window.innerHeight && rect.top >= 0 && rect.top < window.innerHeight / 2) return;
  element.scrollIntoView({ block: rect.height > window.innerHeight * 0.8 ? 'start' : 'center', inline: 'nearest' });
}

/**
 * Tant que la nouvelle cible n'est pas trouvée, `box` garde la précédente, pour glisser de l'une à l'autre ;
 * `found` ne concerne que la cible demandée.
 */
export function useTargetBox(selector: string | undefined, hidden: string | undefined) {
  // Avec sa cible : une cible absente ne doit pas hériter de la place de la précédente.
  const [measured, setMeasured] = useState<{ selector: string; box: TargetBox | null } | null>(null);
  useEffect(() => {
    if (!selector) return;
    let frame = 0;
    let revealed = false;
    let clicked = false;
    let last: TargetBox | null | undefined;
    const start = performance.now();
    const tick = () => {
      const element = findTarget(selector);
      if (element && !revealed) {
        reveal(element);
        revealed = true;
      }
      // Une seule fois : l'utilisateur peut ensuite changer d'onglet.
      if (!element && hidden && !clicked) {
        const opener = findTarget(hidden);
        opener?.click();
        clicked = opener !== null;
      }
      const rect = element?.getBoundingClientRect();
      const next = element && rect
        ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height, inBar: element.closest('[data-titlebar]') !== null }
        : null;
      const settling = next === null && last === undefined && performance.now() - start < SETTLE_MS;
      if (!settling && (last === undefined || !sameBox(next, last))) {
        last = next;
        setMeasured({ selector, box: next });
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [selector, hidden]);
  if (!selector && measured) setMeasured(null);
  const box = selector ? (measured?.box ?? null) : null;
  return { box, found: box !== null && measured?.selector === selector };
}

/** Lit la page à intervalle régulier : ce que l'utilisateur y fait n'est pas dans l'état de la visite. */
export function usePolled(read: () => boolean, active: boolean): boolean {
  const [value, setValue] = useState(false);
  const poll = useEffectEvent(() => setValue(read()));
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(poll);
    const timer = setInterval(poll, 200);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return active && value;
}

export const companyFilled = () => Boolean(document.querySelector<HTMLInputElement>('#f-company')?.value.trim());
export const historySelected = () => document.querySelector('[data-tour="tab-history"][aria-selected="true"]') !== null;

/** Fenêtre ou menu que l'étape n'attend pas : la visite s'efface le temps qu'il soit ouvert. */
function foreignLayer(selector: string | undefined, sheetExpected: boolean): boolean {
  const layers = document.querySelectorAll('[role="dialog"]:not([data-tour-card]), [role="alertdialog"], [role="menu"]');
  return Array.from(layers).some((layer) => {
    if (sheetExpected && layer.matches('[data-tour="sheet"]')) return false;
    return !selector || !(layer.matches(selector) || layer.querySelector(selector));
  });
}

/**
 * Suit les fenêtres à l'instant où elles s'ouvrent et se ferment : relues par intervalles,
 * la page s'éclaircirait entre la disparition de leur fond et le retour du voile.
 */
export function useForeignLayer(selector: string | undefined, sheetExpected: boolean): boolean {
  const [layered, setLayered] = useState(false);
  useEffect(() => {
    const read = () => setLayered(foreignLayer(selector, sheetExpected));
    const first = setTimeout(read);
    // Affiché avant la prochaine image.
    const observer = new MutationObserver(() => flushSync(read));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(first);
      observer.disconnect();
    };
  }, [selector, sheetExpected]);
  return layered;
}

/** La bulle reste où elle était quand sa cible disparaît (offre triée) : pas d'aller-retour par le centre. */
export function useHeldBox(box: TargetBox | null, found: boolean, inside: boolean, selector: string | undefined) {
  const [held, setHeld] = useState<{ selector: string; box: TargetBox; inside: boolean } | null>(null);
  if (found && box && selector && held?.box !== box) setHeld({ selector, box, inside });
  if (box) return { box, inside };
  return held && held.selector === selector ? held : { box: null, inside };
}

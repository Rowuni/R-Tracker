import { useEffect, useEffectEvent } from 'react';
import { isTypingTarget } from '@/hooks/use-hotkeys';
import { blocksKey } from '@/lib/tour-guard';

const POINTER_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'touchstart'] as const;
const CARD = '[data-tour-card]';
/** Listes et calendriers ouverts depuis la zone montrée, affichés ailleurs dans la page. */
const POPPER = '[data-radix-popper-content-wrapper]';
/** Fermer la fiche en cours de saisie ferait perdre l'étape. */
const CLOSE = '[data-close]';
const CONTROLS = 'button, a, summary, [role="button"], [role="tab"], [tabindex]';

export function useTourGuard(active: boolean, zone: string | undefined, allowNew: boolean): void {
  const places = (target: EventTarget | null) => {
    const element = target instanceof Element ? target : null;
    const inCard = Boolean(element?.closest(CARD));
    const inZone = Boolean(element && !element.closest(CLOSE) && (element.closest(POPPER) || (zone && element.closest(zone))));
    return { element, inCard, inZone };
  };
  const onPointer = useEffectEvent((event: Event) => {
    const { inCard, inZone } = places(event.target);
    // Les clics que la visite déclenche elle-même (rouvrir un onglet) passent.
    if (!event.isTrusted || inCard || inZone) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  });
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const { element, inCard, inZone } = places(event.target);
    const typing = isTypingTarget(event.target);
    const onControl = Boolean(element?.matches(CONTROLS));
    if (!blocksKey({ key: event.key, mod: event.ctrlKey || event.metaKey, inCard, inZone, typing, onControl, allowNew })) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  });

  useEffect(() => {
    if (!active) return;
    // En capture sur la fenêtre : avant les fiches, le glisser-déposer et les raccourcis.
    const options = { capture: true, passive: false };
    const pointer = (event: Event) => onPointer(event);
    const key = (event: KeyboardEvent) => onKey(event);
    for (const type of POINTER_EVENTS) window.addEventListener(type, pointer, options);
    window.addEventListener('keydown', key, options);
    return () => {
      for (const type of POINTER_EVENTS) window.removeEventListener(type, pointer, options);
      window.removeEventListener('keydown', key, options);
    };
  }, [active]);
}

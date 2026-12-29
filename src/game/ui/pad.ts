import type { PadKey } from '../core/input';

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/** Manette dans une fenêtre du jeu : elle se conduit comme Entrée, Échap et Tab. */
export function pressPad(key: PadKey): void {
  const windows = [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="menu"]')];
  const open = windows.at(-1) ?? [...document.querySelectorAll<HTMLElement>('[data-game-window]')].filter((el) => el.offsetParent !== null).at(-1);
  if (!open) return;
  const active = document.activeElement instanceof HTMLElement && open.contains(document.activeElement) ? document.activeElement : null;
  if (key === 'back') {
    (active ?? open).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return;
  }
  if (key === 'confirm' && active) {
    active.click();
    return;
  }
  const items = [...open.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.checkVisibility({ visibilityProperty: true }));
  if (items.length === 0) return;
  const step = key === 'previous' ? -1 : 1;
  const next = active ? items[(items.indexOf(active) + step + items.length) % items.length] : items[0];
  next.focus();
  next.scrollIntoView({ block: 'nearest' });
}

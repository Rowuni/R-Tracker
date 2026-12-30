import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type { Keys } from '../core/keys';
import { PAD_BUTTONS, brandOf, buttonLabel, buttonTint, type Device, type PadAction } from '../core/pad';
import { labelOf } from './keys';

/** Le dernier appareil utilisé : les touches affichées sont les siennes. */
let device: Device = 'keyboard';
const listeners = new Set<() => void>();

function take(next: Device): void {
  if (next === device) return;
  device = next;
  listeners.forEach((notify) => notify());
}

export const takePad = (id: string): void => take(brandOf(id));

/** Une frappe ou un clic ramène au clavier ; la manette, elle, se signale depuis le moteur. */
export function watchKeyboard(): () => void {
  const abort = new AbortController();
  // Une fenêtre conduite à la manette reçoit de fausses frappes : elles ne comptent pas.
  const heard = (e: Event) => { if (e.isTrusted) take('keyboard'); };
  for (const type of ['keydown', 'pointerdown', 'wheel']) window.addEventListener(type, heard, { capture: true, passive: true, signal: abort.signal });
  return () => abort.abort();
}

const subscribe = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
export const useDevice = (): Device => useSyncExternalStore(subscribe, () => device);

export type Sign = PadAction | 'menu' | 'close';
const buttonOf = (action: Sign): number => PAD_BUTTONS[action === 'close' ? 'jump' : action];

/** Nom de la touche ou du bouton d'une action, pour l'appareil que l'on a en main. */
export function signOf(action: Sign, keys: Keys, on: Device): string {
  if (on !== 'keyboard') return buttonLabel(on, buttonOf(action));
  return action === 'menu' || action === 'close' ? t('Échap') : labelOf(keys[action]);
}

interface PadSignProps {
  label: string;
  tint?: string;
  className?: string;
}
/** Bouton de manette : rond pour une lettre ou un symbole, sinon comme une touche. */
export const PadSign = ({ label, tint, className }: PadSignProps) => <kbd className={cn('g-key', label.length === 1 && !/[↑→+]/.test(label) && '!rounded-full', /[○□△]/.test(label) && '!text-lg !leading-none', className)} style={tint ? { background: tint } : undefined}>{label}</kbd>;

/** La touche ou le bouton d'une action, tel qu'il est sous les doigts du joueur. */
export function KeySign({ action, keys, className }: { action: Sign; keys: Keys; className?: string }) {
  const on = useDevice();
  const label = signOf(action, keys, on);
  return on === 'keyboard' ? <kbd className={cn('g-key', className)}>{label}</kbd> : <PadSign label={label} tint={buttonTint(on, buttonOf(action))} className={className} />;
}

/** Croix d'une fenêtre ; à la manette, le bouton qui la ferme. */
export function CloseSign({ children }: { children: React.ReactNode }) {
  const on = useDevice();
  return on === 'keyboard' ? children : <PadSign label={buttonLabel(on, buttonOf('close'))} tint={buttonTint(on, buttonOf('close'))} />;
}

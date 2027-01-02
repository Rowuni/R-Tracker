import type { KeyAction } from './keys';

/** Ce que le joueur a en main : le clavier et la souris, ou une manette. */
export type PadBrand = 'xbox' | 'playstation' | 'nintendo';
export type Device = 'keyboard' | PadBrand;

export type PadAction = Exclude<KeyAction, 'forward' | 'back' | 'left' | 'right' | 'run'>;
/** Bouton de chaque action, dans l'ordre d'une manette standard. */
export const PAD_BUTTONS: Readonly<Record<PadAction | 'menu', number>> = { interact: 0, jump: 1, sniff: 2, map: 3, turn: 5, menu: 9, view: 11, rocket: 12, scent: 14, new: 15 };
/** Boutons qui font la même chose qu'un autre. */
export const PAD_TWINS: Readonly<Record<number, PadAction>> = { 4: 'turn', 8: 'map' };

/** Ce qui est imprimé sur chaque bouton : la même place n'y porte pas le même nom. */
const PRINTED: Readonly<Record<PadBrand, Readonly<Record<number, string>>>> = {
  xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 9: '☰' },
  playstation: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 9: 'Options' },
  nintendo: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 9: '+' },
};
const COMMON: Readonly<Record<number, string>> = { 11: 'R3', 12: '↑', 14: '←', 15: '→' };

/** Marque d'une manette, d'après le nom que donne le navigateur ; à défaut, les lettres d'une Xbox. */
export function brandOf(id: string): PadBrand {
  if (/054c|playstation|dual(?:shock|sense)/i.test(id)) return 'playstation';
  return /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox';
}

export const buttonLabel = (brand: PadBrand, button: number): string => PRINTED[brand][button] ?? COMMON[button] ?? '';

/** Couleur d'origine du bouton ; undefined : blanc. */
const TINTS: Readonly<Partial<Record<PadBrand, readonly string[]>>> = {
  xbox: ['#a9dc9a', '#f2a59b', '#a7c9f2', '#f5dc88'],
  playstation: ['#a7c9f2', '#f2a59b', '#f0b4dc', '#a9dc9a'],
};
export const buttonTint = (brand: PadBrand, button: number): string | undefined => TINTS[brand]?.[button];

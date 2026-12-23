import { describe, expect, it } from 'vitest';
import { blocksKey, type GuardedKey } from './tour-guard';

const press = (key: string, extra: Partial<GuardedKey> = {}): GuardedKey => ({
  key, mod: false, inCard: false, inZone: false, typing: false, onControl: false, allowNew: false, ...extra,
});

describe('clavier pendant une étape guidée', () => {
  it('bloque la recherche et les raccourcis qui emmènent ailleurs', () => {
    expect(blocksKey(press('k', { mod: true }))).toBe(true);
    expect(blocksKey(press('/'))).toBe(true);
    expect(blocksKey(press('N'))).toBe(true);
  });

  it('laisse écrire, et « N » quand l’étape le demande', () => {
    expect(blocksKey(press('n', { typing: true, inZone: true }))).toBe(false);
    expect(blocksKey(press('n', { allowNew: true }))).toBe(false);
    expect(blocksKey(press('a', { typing: true, inZone: true }))).toBe(false);
  });

  it('ne ferme pas la fiche avec Échap, sauf depuis la bulle', () => {
    expect(blocksKey(press('Escape', { inZone: true }))).toBe(true);
    expect(blocksKey(press('Escape', { inCard: true }))).toBe(false);
  });

  it('n’active pas un bouton hors de la zone montrée', () => {
    expect(blocksKey(press('Enter', { onControl: true }))).toBe(true);
    expect(blocksKey(press(' ', { onControl: true }))).toBe(true);
    expect(blocksKey(press('Enter', { onControl: true, inZone: true }))).toBe(false);
    expect(blocksKey(press('Enter', { onControl: true, inCard: true }))).toBe(false);
  });

  it('laisse les touches du tri et la tabulation', () => {
    for (const key of ['ArrowRight', 'ArrowUp', '3', 'z', 'Tab']) expect(blocksKey(press(key))).toBe(false);
  });
});

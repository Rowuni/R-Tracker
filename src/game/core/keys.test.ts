import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS, canBind, keyLabel, rebind, validKeys } from './keys';

describe('touches du clavier', () => {
  it('ouvrent le plan avec C', () => {
    expect(DEFAULT_KEYS.map).toBe('KeyC');
  });

  it('se changent, et s’échangent quand elles servent déjà', () => {
    expect(rebind(DEFAULT_KEYS, 'map', 'KeyP').map).toBe('KeyP');
    expect(rebind(DEFAULT_KEYS, 'map', 'KeyE')).toMatchObject({ map: 'KeyE', interact: 'KeyC' });
  });

  it('donnent une touche de secours à une action nouvelle dont la touche est déjà prise', () => {
    const { rocket: _rocket, ...before } = DEFAULT_KEYS;
    const keys = validKeys({ ...before, map: 'KeyX' });
    expect(keys.map).toBe('KeyX');
    expect(keys.rocket).not.toBe('KeyX');
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(keys).length);
  });

  it.each(['Escape', 'Enter', 'ArrowUp', 'Backquote', 'F5', 'MetaLeft', ''])('gardent %s pour le jeu ou le système', (code) => {
    expect(canBind(code)).toBe(false);
    expect(rebind(DEFAULT_KEYS, 'map', code)).toBe(DEFAULT_KEYS);
  });

  it('reviennent à l’origine si la partie est abîmée', () => {
    const keys = validKeys({ map: 'KeyE' });
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(DEFAULT_KEYS).length);
    expect(validKeys({ map: 'KeyP' }).map).toBe('KeyP');
    expect(validKeys(undefined)).toEqual(DEFAULT_KEYS);
  });

  it('portent le nom écrit sur le clavier', () => {
    expect(keyLabel('KeyW', null, true)).toBe('Z');
    expect(keyLabel('KeyW', null, false)).toBe('W');
    expect(keyLabel('KeyW', new Map([['KeyW', 'é']]), false)).toBe('É');
    expect(keyLabel('Digit3', null, true)).toBe('3');
    expect(keyLabel('Backquote', null, true)).toBe('²');
  });
});

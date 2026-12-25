import { describe, expect, it, vi } from 'vitest';
import { CALL_ACCELERATOR, createCallShortcut, openCallIn } from './call-shortcut';

describe('raccourci d’appel', () => {
  it('ne s’enregistre qu’une fois et se retire', () => {
    const registry = { register: vi.fn(() => true), unregister: vi.fn() };
    const open = vi.fn();
    const shortcut = createCallShortcut(registry, open);
    expect(shortcut.set(true)).toBe(true);
    expect(shortcut.set(true)).toBe(true);
    expect(registry.register).toHaveBeenCalledExactlyOnceWith(CALL_ACCELERATOR, open);
    expect(shortcut.set(false)).toBe(true);
    expect(registry.unregister).toHaveBeenCalledExactlyOnceWith(CALL_ACCELERATOR);
  });

  it('dit quand un autre programme l’utilise déjà, et réessaie ensuite', () => {
    const register = vi.fn<() => boolean>().mockReturnValueOnce(false).mockImplementationOnce(() => { throw new Error('refus'); }).mockReturnValue(true);
    const shortcut = createCallShortcut({ register, unregister: vi.fn() }, vi.fn());
    expect(shortcut.set(true)).toBe(false);
    expect(shortcut.set(true)).toBe(false);
    expect(shortcut.set(true)).toBe(true);
  });

  it('prévient la page sans la recharger, sauf si elle n’est pas prête', async () => {
    const executeJavaScript = vi.fn<() => Promise<unknown>>().mockResolvedValue(true);
    expect(await openCallIn({ isLoading: () => true, executeJavaScript })).toBe(false);
    expect(executeJavaScript).not.toHaveBeenCalled();
    expect(await openCallIn({ isLoading: () => false, executeJavaScript })).toBe(true);
    // Chargée mais pas encore à l'écoute, ou fermée entre-temps : l'adresse de l'appel prend le relais.
    executeJavaScript.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('page fermée'));
    expect(await openCallIn({ isLoading: () => false, executeJavaScript })).toBe(false);
    expect(await openCallIn({ isLoading: () => false, executeJavaScript })).toBe(false);
  });
});

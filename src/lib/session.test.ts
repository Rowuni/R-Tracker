import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let redeemSignInCode: typeof import('./session').redeemSignInCode;
let sessionToken: typeof import('./session').sessionToken;

describe('session du navigateur', () => {
  let stored: Map<string, string>;
  let replaced: string[];

  function page(hash: string, status = 200, body: unknown = { success: true, data: { token: 'jeton' } }) {
    vi.stubGlobal('location', { hash, pathname: '/pipeline', search: '?app=1' });
    const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  beforeEach(async () => {
    // Module neuf : son secours en mémoire ne passe pas d'un test à l'autre.
    vi.resetModules();
    ({ redeemSignInCode, sessionToken } = await import('./session'));
    stored = new Map();
    replaced = [];
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
    vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, url: string) => void replaced.push(url) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('échange le code du lien contre un jeton, et l’efface de l’adresse', async () => {
    const fetch = page('#code=abc.def.ghi');
    await redeemSignInCode();
    expect(fetch).toHaveBeenCalledWith('/api/session', expect.objectContaining({ method: 'POST', body: JSON.stringify({ code: 'abc.def.ghi' }) }));
    expect(sessionToken()).toBe('jeton');
    expect(replaced).toEqual(['/pipeline?app=1']);
  });

  it('garde le jeton précédent quand le code est refusé', async () => {
    stored.set('r-tracker:session', 'ancien');
    page('#code=use', 401, { success: false, error: { message: 'non' } });
    await redeemSignInCode();
    expect(sessionToken()).toBe('ancien');
    expect(replaced).toEqual(['/pipeline?app=1']);
  });

  it('ne fait rien sans code', async () => {
    const fetch = page('#section');
    await redeemSignInCode();
    expect(fetch).not.toHaveBeenCalled();
    expect(sessionToken()).toBe('1');
  });
});

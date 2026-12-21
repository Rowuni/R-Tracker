import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError, callApp, isJobBoardHost, isLocalBase } from './api';

describe('garde-fous de l’extension', () => {
  it('ne parle qu’à une application sur cet ordinateur', () => {
    expect(isLocalBase('http://localhost:18742')).toBe(true);
    expect(isLocalBase('http://127.0.0.1')).toBe(true);
    expect(isLocalBase('https://pirate.example')).toBe(false);
    expect(isLocalBase('http://localhost.pirate.example')).toBe(false);
    expect(isLocalBase('http://localhost:18742/chemin')).toBe(false);
  });

  it('ne transmet que les liens des sites pris en charge', () => {
    expect(['www.linkedin.com', 'fr.linkedin.com', 'fr.indeed.com', 'www.welcometothejungle.com'].every(isJobBoardHost)).toBe(true);
    expect(['pirate.example', 'linkedin.com.pirate.example', 'notlinkedin.com'].some(isJobBoardHost)).toBe(false);
  });
});

describe('appel de l’application', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stub(stored: Record<string, unknown>, status: number, body: unknown) {
    const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('chrome', { storage: { local: { get: async () => stored } } });
    return fetch;
  }

  it('envoie le code d’appairage enregistré', async () => {
    const fetch = stub({ token: 'code-de-l-application' }, 200, { success: true, data: { ok: true } });
    await expect(callApp('http://localhost:18742', 'GET', '/status')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith('http://localhost:18742/api/extension/status', expect.objectContaining({ headers: { 'x-r-tracker': 'code-de-l-application' } }));
  });

  it('distingue le refus d’appairage des autres erreurs', async () => {
    const fetch = stub({}, 401, { success: false, error: { message: 'Extension non appairée' } });
    const error = await callApp('http://localhost:18742', 'GET', '/status').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 401, message: 'Extension non appairée' });
    expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ headers: { 'x-r-tracker': 'extension' } }));
  });
});

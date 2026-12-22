import { describe, expect, it } from 'vitest';
import { createAuth, SIGN_IN_TTL_MS } from './auth';
import { openDatabase } from './db';
import { createSettingsRepo } from './repos/settings-repo';

const NOW = new Date(2026, 10, 12, 9, 30);

function setup(options: { appToken?: string; db?: ReturnType<typeof openDatabase> } = {}) {
  const db = options.db ?? openDatabase(':memory:');
  let time = NOW.getTime();
  const auth = createAuth({ settings: createSettingsRepo(db), appToken: options.appToken, now: () => new Date(time) });
  return { db, auth, wait: (ms: number) => { time += ms; } };
}

describe('jeton de l’application', () => {
  it('est aléatoire, long et change à chaque lancement', () => {
    const { db, auth } = setup();
    expect(auth.appToken).toMatch(/^[0-9a-f]{64}$/);
    expect(setup({ db }).auth.appToken).not.toBe(auth.appToken);
  });

  it('peut être imposé (tests)', () => {
    expect(setup({ appToken: 'a'.repeat(32) }).auth.appToken).toBe('a'.repeat(32));
  });

  it('refuse un jeton imposé trop court', () => {
    expect(() => setup({ appToken: 'court' })).toThrow();
  });

  it('est seul accepté dans l’en-tête', () => {
    const { auth } = setup();
    expect(auth.isApp(auth.appToken)).toBe(true);
    for (const header of [undefined, '', '1', `${auth.appToken}0`, auth.pairingCode()]) {
      expect(auth.isApp(header)).toBe(false);
    }
  });
});

describe('application de bureau', () => {
  it('n’ouvre aucune session à un navigateur, même relié auparavant', () => {
    const { db, auth: source } = setup();
    const session = source.signIn(source.signInCode())!;
    const desktop = createAuth({ settings: createSettingsRepo(db), browsers: false, now: () => NOW });
    expect(desktop.isApp(desktop.appToken)).toBe(true);
    expect(desktop.isApp(session)).toBe(false);
    expect(desktop.signIn(source.signInCode())).toBeNull();
  });
});

describe('session du navigateur', () => {
  it('s’ouvre avec un code à usage unique', () => {
    const { auth } = setup();
    const code = auth.signInCode();
    const session = auth.signIn(code);
    expect(session).not.toBeNull();
    expect(auth.isApp(session!)).toBe(true);
    expect(auth.signIn(code)).toBeNull();
  });

  it('refuse un code expiré, modifié ou mal formé', () => {
    const { auth, wait } = setup();
    const code = auth.signInCode();
    const [expires, nonce, signature] = code.split('.');
    expect(auth.signIn(`${Number(expires) + 1000}.${nonce}.${signature}`)).toBeNull();
    expect(auth.signIn('n’importe quoi')).toBeNull();
    expect(auth.signIn('')).toBeNull();
    wait(SIGN_IN_TTL_MS + 1);
    expect(auth.signIn(code)).toBeNull();
  });

  it('un code déjà servi le reste après un redémarrage, ou dans une autre copie', () => {
    const first = setup();
    const code = first.auth.signInCode();
    expect(first.auth.signIn(code)).not.toBeNull();
    expect(setup({ db: first.db }).auth.signIn(code)).toBeNull();
  });

  it('survit au redémarrage : un second lancement peut fabriquer un code', () => {
    const first = setup();
    const session = first.auth.signIn(first.auth.signInCode())!;
    const second = setup({ db: first.db });
    expect(second.auth.isApp(session)).toBe(true);
    expect(first.auth.signIn(second.auth.signInCode())).not.toBeNull();
  });

  it('se ferme pour tous les navigateurs à la demande', () => {
    const { auth } = setup();
    const session = auth.signIn(auth.signInCode())!;
    const code = auth.signInCode();
    auth.disconnectBrowsers();
    expect(auth.isApp(session)).toBe(false);
    expect(auth.signIn(code)).toBeNull();
  });

  it('n’est pas valable pour d’autres données', () => {
    const code = setup().auth.signInCode();
    expect(setup().auth.signIn(code)).toBeNull();
  });

  it('prouve au second lancement qu’il connaît le même secret, sans le révéler', () => {
    const first = setup();
    const second = setup({ db: first.db });
    const proof = first.auth.proof('alea-1');
    expect(second.auth.proof('alea-1')).toBe(proof);
    expect(second.auth.proof('alea-2')).not.toBe(proof);
    expect(setup().auth.proof('alea-1')).not.toBe(proof);
    // La preuve n'est ni une session ni un code.
    expect(first.auth.isApp(proof)).toBe(false);
  });
});

describe('appairage de l’extension', () => {
  it('garde le même code d’un lancement à l’autre', () => {
    const { db, auth } = setup();
    const code = auth.pairingCode();
    expect(code).toMatch(/^[\w-]{32}$/);
    expect(setup({ db }).auth.pairingCode()).toBe(code);
    expect(auth.isExtension(code)).toBe(true);
    for (const header of [undefined, '', 'extension', auth.appToken]) expect(auth.isExtension(header)).toBe(false);
  });

  it('un nouveau code remplace l’ancien', () => {
    const { auth } = setup();
    const old = auth.pairingCode();
    const next = auth.renewPairingCode();
    expect(next).not.toBe(old);
    expect(auth.isExtension(old)).toBe(false);
    expect(auth.isExtension(next)).toBe(true);
  });
});

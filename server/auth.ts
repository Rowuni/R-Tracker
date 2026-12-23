// Qui peut appeler l'API : la fenêtre de l'application (jeton du lancement), un navigateur ouvert
// avec un lien à usage unique (jeton de session), ou l'extension appairée.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { SettingsRepo } from './repos/settings-repo';

/** Réglages propres à l'ordinateur : jamais dans une sauvegarde. */
const SESSION_KEY = 'sessionKey';
const PAIRING_KEY = 'extensionToken';
/** Codes déjà servis, avec leur expiration : gardés pour survivre à un redémarrage. */
const USED_KEY = 'usedSignInCodes';

export const SIGN_IN_TTL_MS = 60 * 60_000;
export const MIN_TOKEN_LENGTH = 32;

const secretSchema = z.string().min(MIN_TOKEN_LENGTH);
const usedSchema = z.record(z.string(), z.number());

function same(given: string | undefined, wanted: string): boolean {
  const a = Buffer.from(given ?? '');
  const b = Buffer.from(wanted);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface AuthOptions {
  settings: SettingsRepo;
  /** Imposé par l'application de bureau et les tests ; sinon tiré au hasard. */
  appToken?: string;
  now?: () => Date;
  /** Faux avec l'application de bureau : seul le jeton de sa fenêtre est accepté. */
  browsers?: boolean;
}

export function createAuth({ settings, appToken = randomBytes(32).toString('hex'), now = () => new Date(), browsers = true }: AuthOptions) {
  if (appToken.length < MIN_TOKEN_LENGTH) throw new Error(`Jeton trop court : ${MIN_TOKEN_LENGTH} caractères au minimum`);
  /** Lu à chaque fois : une autre copie de R-Tracker sur la même base doit voir le même secret. */
  function stored(key: string, bytes: number): string {
    const existing = settings.local(key, secretSchema, '');
    if (existing !== '') return existing;
    const created = randomBytes(bytes).toString('base64url');
    settings.setLocal(key, created);
    return created;
  }

  const sign = (text: string): string => createHmac('sha256', stored(SESSION_KEY, 32)).update(text).digest('base64url');
  const sessionValue = (): string => sign('session');

  return {
    appToken,

    /** L'en-tête porte le jeton de la fenêtre, ou celui d'une session du navigateur. */
    isApp(header: string | undefined): boolean {
      return same(header, appToken) || (browsers && same(header, sessionValue()));
    },

    signInCode(ttlMs: number = SIGN_IN_TTL_MS): string {
      const payload = `${now().getTime() + ttlMs}.${randomBytes(12).toString('base64url')}`;
      return `${payload}.${sign(`code.${payload}`)}`;
    },

    /** Jeton de session, ou null si le code a déjà servi, a expiré ou a été modifié. */
    signIn(code: string): string | null {
      if (!browsers) return null;
      const [expires, nonce, signature, ...rest] = code.split('.');
      if (!expires || !nonce || !signature || rest.length > 0) return null;
      const time = now().getTime();
      if (!same(signature, sign(`code.${expires}.${nonce}`)) || !(Number(expires) >= time)) return null;
      const used = settings.local(USED_KEY, usedSchema, {} as Record<string, number>);
      if (Object.hasOwn(used, nonce)) return null;
      const alive = Object.entries(used).filter(([, until]) => until >= time);
      settings.setLocal(USED_KEY, Object.fromEntries([...alive, [nonce, Number(expires)]]));
      return sessionValue();
    },

    /** Réponse à un défi : seul qui lit la base peut la calculer. */
    proof: (nonce: string): string => sign(`health.${nonce}`),

    /** Change le secret : les navigateurs déjà reliés doivent rouvrir un lien. */
    disconnectBrowsers(): void {
      settings.setLocal(SESSION_KEY, '');
    },

    pairingCode: (): string => stored(PAIRING_KEY, 24),

    renewPairingCode(): string {
      settings.setLocal(PAIRING_KEY, '');
      return this.pairingCode();
    },

    isExtension(header: string | undefined): boolean {
      return same(header, this.pairingCode());
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;

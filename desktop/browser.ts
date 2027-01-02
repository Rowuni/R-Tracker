import { BROWSER_PARTITION } from '../shared/browser';

/** Navigateur du jeu : une page web affichée dans la fenêtre de R-Tracker, sans aucun accès à l'application. */

export function isWebUrl(target: string): boolean {
  return URL.canParse(target) && ['http:', 'https:'].includes(new URL(target).protocol);
}

/** Seule la vue prévue peut s'ouvrir, sur le web et dans sa propre session. */
export function guestAllowed({ src = '', partition }: { src?: string; partition?: string }): boolean {
  return partition === BROWSER_PARTITION && (src === 'about:blank' || isWebUrl(src));
}

/** Réglages imposés, quoi que demande la page qui crée la vue. */
export function guestPreferences(asked: Record<string, unknown>): Record<string, unknown> {
  const { preload: _preload, preloadURL: _preloadURL, ...others } = asked;
  return {
    ...others,
    partition: BROWSER_PARTITION, nodeIntegration: false, nodeIntegrationInSubFrames: false, nodeIntegrationInWorker: false,
    contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
    // Les sites ne proposent plus de clé d'accès : voir withoutPasskeys.
    disableBlinkFeatures: 'WebAuth',
  };
}

const PERMISSIONS_POLICY = 'permissions-policy';
const NO_PASSKEYS = 'publickey-credentials-get=(), publickey-credentials-create=()';

/**
 * Sans cela, Google ouvre la fenêtre de Windows « Connectez votre clé d'accès » dès l'adresse saisie, et il
 * faut la fermer pour voir le champ du mot de passe. La dernière règle l'emporte : la nôtre passe après celles du site.
 */
export function withoutPasskeys(headers: Record<string, string[]> = {}): Record<string, string[]> {
  const others = Object.entries(headers).filter(([name]) => name.toLowerCase() !== PERMISSIONS_POLICY);
  const asked = Object.entries(headers).filter(([name]) => name.toLowerCase() === PERMISSIONS_POLICY).flatMap(([, values]) => values);
  return { ...Object.fromEntries(others), 'Permissions-Policy': [[...asked, NO_PASSKEYS].join(', ')] };
}

/** Des sites refusent un navigateur qu'ils ne connaissent pas : on ne garde que Chrome. */
export function browserUserAgent(userAgent: string): string {
  return userAgent.replace(/\s(?:r-tracker|R-Tracker|Electron)\/\S+/g, '');
}

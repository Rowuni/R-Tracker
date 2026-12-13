import { CLIENT_HEADER } from '../../shared/http';

/** Appels à l'application locale, partagés par la fenêtre et le service d'arrière-plan. */
export const DEFAULT_BASE = 'http://localhost:18742';

/** L'application tourne sur cet ordinateur : aucune autre adresse n'est acceptée (les liens lus n'iront nulle part ailleurs). */
export function isLocalBase(value: string): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(value);
}

/** Adresse de l'application : celle saisie dans la fenêtre, sinon le port par défaut. */
export async function loadBase(): Promise<string> {
  const stored = await chrome.storage.local.get('base');
  return typeof stored.base === 'string' && isLocalBase(stored.base) ? stored.base : DEFAULT_BASE;
}

export async function callApp<T>(base: string, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${base}/api/extension${path}`, {
    method,
    headers: { [CLIENT_HEADER]: 'extension', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  });
  const payload = (await res.json()) as { success: boolean; data?: T; error?: { message: string } };
  if (!payload.success) throw new Error(payload.error?.message ?? String(res.status));
  return payload.data as T;
}

/**
 * Sites où l'extension peut signaler les offres déjà suivies, sur autorisation de l'utilisateur
 * (optional_host_permissions du manifeste : les deux listes doivent rester identiques).
 */
export const JOB_BOARDS = [
  'https://*.linkedin.com/*',
  'https://*.indeed.com/*',
  'https://www.welcometothejungle.com/*',
] as const;

export const BADGES_SCRIPT_ID = 'r-tracker-badges';

/** Sites des badges, reconnus à leur nom d'hôte. */
export function isJobBoardHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return /(^|\.)linkedin\.com$/.test(host) || /(^|\.)indeed\.com$/.test(host) || host === 'www.welcometothejungle.com';
}

export interface TrackedOffer {
  url: string;
  id: string;
  company: string;
  status: string;
}

/** Message du script de page vers le service d'arrière-plan. */
export interface TrackedRequest {
  type: 'tracked';
  urls: string[];
}

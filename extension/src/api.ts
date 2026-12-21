import { CLIENT_HEADER } from '../../shared/http';

export const DEFAULT_BASE = 'http://localhost:18742';

/** Seule une adresse locale est acceptée. */
export function isLocalBase(value: string): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(value);
}

export async function loadBase(): Promise<string> {
  const stored = await chrome.storage.local.get('base');
  return typeof stored.base === 'string' && isLocalBase(stored.base) ? stored.base : DEFAULT_BASE;
}

/** Refus de l'application : 401 tant que l'extension n'est pas appairée. */
export class AppError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Code d'appairage copié depuis les paramètres de R-Tracker, lisible par la seule extension. */
async function loadToken(): Promise<string> {
  const stored = await chrome.storage.local.get('token');
  return typeof stored.token === 'string' && /^[\w-]+$/.test(stored.token) ? stored.token : 'extension';
}

export async function callApp<T>(base: string, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${base}/api/extension${path}`, {
    method,
    headers: { [CLIENT_HEADER]: await loadToken(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  });
  const payload = (await res.json()) as { success: boolean; data?: T; error?: { message: string } };
  if (!payload.success) throw new AppError(res.status, payload.error?.message ?? String(res.status));
  return payload.data as T;
}

/** À garder identique à optional_host_permissions du manifeste. */
export const JOB_BOARDS = [
  'https://*.linkedin.com/*',
  'https://*.indeed.com/*',
  'https://www.welcometothejungle.com/*',
] as const;

export const BADGES_SCRIPT_ID = 'r-tracker-badges';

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

export interface TrackedRequest {
  type: 'tracked';
  urls: string[];
}

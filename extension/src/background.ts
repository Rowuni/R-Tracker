import { BADGES_SCRIPT_ID, JOB_BOARDS, callApp, loadBase, type TrackedOffer, type TrackedRequest } from './api';

/** Le script de page ne peut pas joindre l'application : ce service le fait pour lui. */

const BOARDS = new Set<string>(JOB_BOARDS);

async function syncBadges(): Promise<void> {
  const { origins = [] } = await chrome.permissions.getAll();
  const granted = origins.filter((origin) => BOARDS.has(origin));
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [BADGES_SCRIPT_ID] });
  if (registered.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [BADGES_SCRIPT_ID] });
  if (granted.length === 0) return;
  await chrome.scripting.registerContentScripts([
    { id: BADGES_SCRIPT_ID, matches: granted, js: ['badges.js'], runAt: 'document_idle', persistAcrossSessions: true },
  ]);
}

const sync = () => void syncBadges().catch((error: unknown) => console.error('[R-Tracker] badges :', error));
chrome.runtime.onInstalled.addListener(sync);
chrome.runtime.onStartup.addListener(sync);
chrome.permissions.onAdded.addListener(sync);
chrome.permissions.onRemoved.addListener(sync);

function isTrackedRequest(value: unknown): value is TrackedRequest {
  const request = value as Partial<TrackedRequest> | null;
  return request?.type === 'tracked' && Array.isArray(request.urls) && request.urls.every((url) => typeof url === 'string');
}

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !isTrackedRequest(request)) return false;
  loadBase()
    .then((base) => callApp<{ tracked: TrackedOffer[] }>(base, 'POST', '/tracked', { urls: request.urls.slice(0, 500) }))
    .then(respond, () => respond(null)); // application fermée : pas de badge, le script réessaiera
  return true; // réponse asynchrone
});

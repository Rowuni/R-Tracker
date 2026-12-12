import { isJobBoardHost, type TrackedOffer, type TrackedRequest } from './api';
import { browserLang, message } from './messages';

/**
 * Script posé sur LinkedIn, Indeed et Welcome to the Jungle (si l'utilisateur l'a autorisé) : à côté de chaque
 * annonce déjà suivie dans R-Tracker, un badge « Suivie · Postulée ». Les liens de la page ne quittent pas
 * l'ordinateur : ils ne vont qu'à l'application locale.
 */

const MARK = 'data-r-tracker';
/** Liens d'annonce reconnus ; le serveur fait la correspondance exacte (voir offerUrlKey). */
const OFFER_LINK = /\/jobs\/view\/|[?&]v?jk=[0-9a-f]+|\/companies\/[^/]+\/jobs\/[^/?#]+/i;
const MAX_BATCH = 200;
const lang = browserLang();

const checked = new Set<string>();
const tracked = new Map<string, TrackedOffer>();

/** Liens d'annonce des sites pris en charge : un lien vers un autre site, glissé par la page, n'est pas transmis. */
function offerLinks(): HTMLAnchorElement[] {
  return [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].filter((a) => isJobBoardHost(a.hostname) && OFFER_LINK.test(a.href));
}

/**
 * Badge dans une racine fantôme fermée : les scripts de la page ne lisent ni le statut ni l'identifiant
 * de la candidature, et les styles du site ne le déforment pas.
 */
function badge(offer: TrackedOffer): HTMLSpanElement {
  const host = document.createElement('span');
  host.setAttribute(MARK, '');
  const root = host.attachShadow({ mode: 'closed' });
  const el = document.createElement('span');
  el.textContent = message(lang, 'trackedBadge', offer.status);
  el.title = 'R-Tracker';
  Object.assign(el.style, {
    display: 'inline-block', marginLeft: '6px', padding: '1px 8px', borderRadius: '999px', verticalAlign: 'middle',
    background: '#a14a08', color: '#fff', font: '600 11px/1.6 system-ui, sans-serif', whiteSpace: 'nowrap',
  });
  root.append(el);
  return host;
}

/** Ajoute les badges manquants (la page recrée souvent ses cartes en défilant). */
function decorate(links: readonly HTMLAnchorElement[]): void {
  for (const link of links) {
    const offer = tracked.get(link.href);
    if (offer && !link.querySelector(`[${MARK}]`)) link.append(badge(offer));
  }
}

async function lookup(): Promise<void> {
  // Une seule lecture des liens : les liens ajoutés pendant la requête relancent de toute façon une recherche.
  const links = offerLinks();
  const fresh = [...new Set(links.map((a) => a.href))].filter((url) => !checked.has(url)).slice(0, MAX_BATCH);
  fresh.forEach((url) => checked.add(url));
  if (fresh.length > 0) {
    const request: TrackedRequest = { type: 'tracked', urls: fresh };
    const response = (await chrome.runtime.sendMessage(request)) as { tracked?: TrackedOffer[] } | null | undefined;
    // Application fermée : ces liens seront redemandés au prochain changement de la page.
    if (!response?.tracked) fresh.forEach((url) => checked.delete(url));
    for (const offer of response?.tracked ?? []) tracked.set(offer.url, offer);
  }
  decorate(links);
}

let timer: number | undefined;
const schedule = () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void lookup().catch(() => undefined), 600);
};

new MutationObserver((mutations) => {
  // Nos propres badges ne relancent pas la recherche.
  if (mutations.every((m) => [...m.addedNodes].every((n) => n instanceof HTMLElement && n.hasAttribute(MARK)))) return;
  schedule();
}).observe(document.body, { childList: true, subtree: true });
schedule();

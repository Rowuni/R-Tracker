import type { Application } from './schema';
import { duplicateKey, normalizeText, offerUrlKey } from './text';

/** Du plus sûr au moins sûr. */
export type DuplicateReason = 'url' | 'offer' | 'company';

export interface DuplicateMatch {
  application: Application;
  reason: DuplicateReason;
}

const MAX_MATCHES = 3;

const RANK: Readonly<Record<DuplicateReason, number>> = { url: 0, offer: 1, company: 2 };

interface Draft {
  company: string;
  position: string;
  location: string;
  url: string;
}

export interface Offer {
  company: string;
  position?: string;
  location?: string;
  url?: string;
}

/** Ce qui accompagne un nom de ville sans le changer, dans un texte déjà normalisé. */
const PLACE_NOISE = /\b(?:arrondissement|cedex|hybride?|(?:full )?remote|teletravail(?: partiel| total| complet)?|presentiel|sur site|on site)\b/g;

/**
 * La ville d'un lieu : ce qui précède la première virgule, sans code postal, arrondissement ni mode de travail.
 * Une partie qui ne nomme aucune ville est sautée ; si toutes sont dans ce cas, le lieu est gardé en entier.
 */
function cityOf(location: string): string {
  for (const part of location.replace(/\(\s*france\s*\)/gi, ' ').split(',')) {
    const words = normalizeText(part).replace(PLACE_NOISE, ' ').split(' ').filter((word) => word !== '' && !/\d/.test(word));
    if (words.length > 0) return words.join(' ');
  }
  return normalizeText(location);
}

interface Ad {
  city: string;
  url: string;
}

const adOf = (offer: Offer): Ad => ({ city: cityOf(offer.location ?? ''), url: offerUrlKey(offer.url ?? '') });

/** Même lien d'annonce, ou même ville : « Paris » et « 75008 Paris, Île-de-France », mais pas « Sainte-Foy-lès-Lyon » et « Lyon ». */
function sameAd(a: Ad, b: Ad): boolean {
  return (a.url !== '' && a.url === b.url) || a.city === b.city;
}

/** Offres déjà suivies : même entreprise et même poste, avec le même lieu ou le même lien d'annonce. */
export function createOfferIndex(known: Iterable<Offer> = []) {
  const ads = new Map<string, Ad[]>();
  const keyOf = (offer: Offer) => duplicateKey(offer.company, offer.position ?? '');
  const record = (key: string, ad: Ad) => ads.set(key, [...(ads.get(key) ?? []), ad]);
  for (const offer of known) record(keyOf(offer), adOf(offer));

  return {
    /** Faux pour un doublon, qui n'est pas retenu. */
    add(offer: Offer): boolean {
      const key = keyOf(offer);
      const ad = adOf(offer);
      if (ads.get(key)?.some((other) => sameAd(other, ad))) return false;
      record(key, ad);
      return true;
    },
  };
}

export type OfferIndex = ReturnType<typeof createOfferIndex>;

export function findDuplicates(draft: Draft, applications: readonly Application[]): DuplicateMatch[] {
  const company = normalizeText(draft.company);
  const position = normalizeText(draft.position);
  const ad = adOf(draft);
  const { url } = ad;
  if (company === '' && url === '') return [];
  const matches: DuplicateMatch[] = [];
  for (const application of applications) {
    let reason: DuplicateReason | null = null;
    if (url !== '' && offerUrlKey(application.url) === url) reason = 'url';
    else if (company !== '' && normalizeText(application.company) === company) {
      const appPosition = normalizeText(application.position);
      const samePosition = appPosition !== '' && appPosition === position;
      reason = samePosition && sameAd(adOf(application), ad) ? 'offer' : 'company';
    }
    if (reason) matches.push({ application, reason });
  }
  return matches
    .sort((a, b) => RANK[a.reason] - RANK[b.reason] || b.application.updatedAt.localeCompare(a.application.updatedAt))
    .slice(0, MAX_MATCHES);
}

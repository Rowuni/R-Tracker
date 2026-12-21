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

/** Les mots d'un lieu, sans code postal ni arrondissement, sauf s'il n'y a que cela. */
function placeWords(location: string): string[] {
  const words = normalizeText(location).split(' ').filter(Boolean);
  const names = words.filter((word) => !/\d/.test(word));
  return names.length > 0 ? names : words;
}

interface Ad {
  place: readonly string[];
  url: string;
}

const adOf = (offer: Offer): Ad => ({ place: placeWords(offer.location ?? ''), url: offerUrlKey(offer.url ?? '') });

/** « Paris » couvre « 75008 Paris, Île-de-France ». Un seul lieu renseigné : le lien de l'annonce tranche. */
function sameAd(a: Ad, b: Ad): boolean {
  const [short, long] = a.place.length <= b.place.length ? [a.place, b.place] : [b.place, a.place];
  if (short.length === 0 && long.length > 0) return a.url !== '' && a.url === b.url;
  return short.every((word) => long.includes(word));
}

/** Offres déjà suivies : même entreprise, même poste et même lieu, ou à défaut même annonce. */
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

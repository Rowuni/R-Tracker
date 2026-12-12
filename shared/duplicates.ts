import type { Application } from './schema';
import { normalizeText, offerUrlKey } from './text';

/** Pourquoi une candidature existante ressemble à celle qu'on saisit, du plus au moins sûr. */
export type DuplicateReason = 'url' | 'offer' | 'company';

export interface DuplicateMatch {
  application: Application;
  reason: DuplicateReason;
}

/** Les plus sûres suffisent : au-delà, l'avertissement deviendrait une liste. */
const MAX_MATCHES = 3;

const RANK: Readonly<Record<DuplicateReason, number>> = { url: 0, offer: 1, company: 2 };

interface Draft {
  company: string;
  position: string;
  url: string;
}

/**
 * Candidatures déjà suivies qui ressemblent à la saisie : même annonce, même entreprise et même poste,
 * ou simplement même entreprise. Rien n'est bloqué : c'est un avertissement.
 */
export function findDuplicates(draft: Draft, applications: readonly Application[]): DuplicateMatch[] {
  const company = normalizeText(draft.company);
  const position = normalizeText(draft.position);
  const url = offerUrlKey(draft.url);
  if (company === '' && url === '') return [];
  const matches: DuplicateMatch[] = [];
  // Appelée à chaque frappe : chaque candidature n'est normalisée qu'une fois.
  for (const application of applications) {
    let reason: DuplicateReason | null = null;
    if (url !== '' && offerUrlKey(application.url) === url) reason = 'url';
    else if (company !== '' && normalizeText(application.company) === company) {
      const appPosition = normalizeText(application.position);
      reason = appPosition !== '' && appPosition === position ? 'offer' : 'company';
    }
    if (reason) matches.push({ application, reason });
  }
  return matches
    .sort((a, b) => RANK[a.reason] - RANK[b.reason] || b.application.updatedAt.localeCompare(a.application.updatedAt))
    .slice(0, MAX_MATCHES);
}

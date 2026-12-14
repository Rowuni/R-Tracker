import type { Application } from './schema';
import { normalizeText, offerUrlKey } from './text';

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
  url: string;
}

export function findDuplicates(draft: Draft, applications: readonly Application[]): DuplicateMatch[] {
  const company = normalizeText(draft.company);
  const position = normalizeText(draft.position);
  const url = offerUrlKey(draft.url);
  if (company === '' && url === '') return [];
  const matches: DuplicateMatch[] = [];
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

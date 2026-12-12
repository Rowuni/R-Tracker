/** Minuscules sans accents, ponctuation conservée (heures, dates). */
function foldText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Minuscules, sans accents, ponctuation remplacée par des espaces.
 * Les lettres de tous les alphabets sont conservées, ainsi que + et # (C++, C#).
 */
export function normalizeText(value: string): string {
  return foldText(value).replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
}

/** Clé de détection des doublons : même entreprise + même poste. */
export function duplicateKey(company: string, position: string): string {
  return `${normalizeText(company)}|${normalizeText(position)}`;
}

/** « Entreprise — Poste », ou l'entreprise seule. */
export function offerTitle(app: { company: string; position?: string }): string {
  return app.position ? `${app.company} — ${app.position}` : app.company;
}

/** Nom de domaine lisible d'une URL (sans « www. ») ; l'adresse telle quelle si elle est invalide. */
export function hostname(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url;
}

export function matchesSearch(haystack: readonly string[], query: string): boolean {
  const q = normalizeText(query);
  if (q === '') return true;
  const text = normalizeText(haystack.join(' '));
  return q.split(' ').every((word) => text.includes(word));
}

const TRACKING_PARAM = /^(utm_.*|gclid|fbclid|ref|refid|trackingid|trk|source|src)$/i;

const hostIs = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * Identité d'une annonce sur les grands sites d'emploi, qui la montrent sous plusieurs adresses
 * (page de l'annonce, liste de résultats, sous-domaine du pays, langue). null : site non reconnu.
 */
function jobBoardKey(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (hostIs(host, 'linkedin.com')) {
    const id = /\/jobs\/view\/(?:[^/]*-)?(\d+)/.exec(url.pathname)?.[1] ?? url.searchParams.get('currentJobId');
    return id && /^\d+$/.test(id) ? `linkedin.com/jobs/view/${id}` : '';
  }
  if (/(^|\.)indeed\.[a-z.]+$/.test(host)) {
    const id = url.searchParams.get('jk') ?? url.searchParams.get('vjk');
    return id && /^[0-9a-f]+$/i.test(id) ? `indeed.com/viewjob?jk=${id.toLowerCase()}` : '';
  }
  if (hostIs(host, 'welcometothejungle.com')) {
    const match = /^\/(?:[a-z]{2}\/)?companies\/([^/]+)\/jobs\/([^/]+)/.exec(url.pathname);
    return match ? `welcometothejungle.com/companies/${match[1]}/jobs/${match[2]}` : null;
  }
  return null;
}

/** Clé de comparaison d'une annonce : sans protocole, « www. », ancre ni paramètres de suivi. Vide si l'adresse est invalide. */
export function offerUrlKey(url: string): string {
  if (!URL.canParse(url)) return '';
  const parsed = new URL(url);
  const board = jobBoardKey(parsed);
  if (board !== null) return board;
  // Une page d'accueil ou « /careers » nue ne désigne pas une annonce précise.
  if (!/\d/.test(parsed.pathname + parsed.search) && parsed.pathname.split('/').filter(Boolean).length < 2) return '';
  const params = [...parsed.searchParams].filter(([name]) => !TRACKING_PARAM.test(name)).map(([k, v]) => `${k}=${v}`).sort();
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.hostname.replace(/^www\./, '')}${path}${params.length > 0 ? `?${params.join('&')}` : ''}`;
}

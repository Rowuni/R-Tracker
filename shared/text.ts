export function foldText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Garde + et # (C++, C#) et les lettres de tous les alphabets. */
export function normalizeText(value: string): string {
  return foldText(value).replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
}

export function duplicateKey(company: string, position: string): string {
  return `${normalizeText(company)}|${normalizeText(position)}`;
}

export function offerTitle(app: { company: string; position?: string }): string {
  return app.position ? `${app.company} · ${app.position}` : app.company;
}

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

/** Une même annonce a plusieurs adresses ; null : site non reconnu. */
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

export function offerUrlKey(url: string): string {
  if (!URL.canParse(url)) return '';
  const parsed = new URL(url);
  const board = jobBoardKey(parsed);
  if (board !== null) return board;
  // Une page d'accueil ou « /careers » ne désigne pas une annonce.
  if (!/\d/.test(parsed.pathname + parsed.search) && parsed.pathname.split('/').filter(Boolean).length < 2) return '';
  const params = [...parsed.searchParams].filter(([name]) => !TRACKING_PARAM.test(name)).map(([k, v]) => `${k}=${v}`).sort();
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.hostname.replace(/^www\./, '')}${path}${params.length > 0 ? `?${params.join('&')}` : ''}`;
}

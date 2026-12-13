import { hostname } from '../../shared/text';
import { htmlToText as sharedHtmlToText } from '../../shared/html';
import type { PageSnapshot } from './collect';

export type Lang = 'fr' | 'en';

/** Offre préremplie dans la fenêtre de l'extension, modifiable avant l'envoi. */
export interface OfferDraft {
  company: string;
  position: string;
  location: string;
  url: string;
  source: string;
  workMode: string;
  salary: string;
  /** Date limite de candidature (AAAA-MM-JJ), d'après le champ validThrough de l'annonce. */
  deadline: string;
  notes: string;
}

const NOTES_MAX = 1_500;

/** Sites d'emploi connus, pour la colonne « Source ». */
const SOURCES: [RegExp, string][] = [
  [/(^|\.)linkedin\./, 'LinkedIn'],
  [/(^|\.)indeed\./, 'Indeed'],
  [/(^|\.)welcometothejungle\./, 'Welcome to the Jungle'],
  [/(^|\.)hellowork\./, 'HelloWork'],
  [/(^|\.)apec\.fr$/, 'APEC'],
  [/(^|\.)jobteaser\./, 'JobTeaser'],
  [/(^|\.)(francetravail|pole-emploi)\./, 'France Travail'],
  [/(^|\.)glassdoor\./, 'Glassdoor'],
  [/(^|\.)cadremploi\./, 'Cadremploi'],
  [/(^|\.)meteojob\./, 'Meteojob'],
  [/(^|\.)monster\./, 'Monster'],
  [/(^|\.)wellfound\./, 'Wellfound'],
  [/(^|\.)stepstone\./, 'StepStone'],
  [/(^|\.)l-etudiant\./, 'L’Etudiant'],
];

const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|msclkid|refId|trackingId|trk|tk|from|src|ref|eid|origin)$/i;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** Texte d'une description HTML : balises retirées, entités décodées, puces et espaces normalisés. */
export function htmlToText(html: string): string {
  return sharedHtmlToText(html, { bullets: true })
    .replace(/ *\n */g, '\n')
    .replace(/\n+(?=• )/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).trimEnd()}…`;
}

/** Première annonce schema.org JobPosting des blocs JSON-LD, y compris dans un @graph ou une liste. */
export function findJobPosting(blocks: readonly string[]): Json | null {
  const visit = (node: unknown): Json | null => {
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = visit(item);
        if (found) return found;
      }
      return null;
    }
    if (!isObject(node)) return null;
    const type = node['@type'];
    if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return node;
    return visit(node['@graph']);
  };
  for (const block of blocks) {
    try {
      const found = visit(JSON.parse(block));
      if (found) return found;
    } catch {
      // bloc JSON-LD mal formé : on passe au suivant
    }
  }
  return null;
}

function postingLocation(posting: Json): string {
  const locations = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation];
  for (const place of locations) {
    const address = isObject(place) ? place.address : undefined;
    if (isObject(address)) {
      const city = str(address.addressLocality) || str(address.addressRegion);
      if (city) return city;
    }
    if (typeof address === 'string' && address.trim()) return address.trim();
  }
  return '';
}

const SALARY_UNITS: Record<Lang, Record<string, string>> = {
  fr: { HOUR: 'heure', DAY: 'jour', WEEK: 'semaine', MONTH: 'mois', YEAR: 'an' },
  en: { HOUR: 'hour', DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' },
};

function postingSalary(posting: Json, lang: Lang): string {
  const salary = posting.baseSalary;
  if (!isObject(salary)) return str(salary);
  const value = isObject(salary.value) ? salary.value : { value: salary.value };
  const format = (n: unknown) => {
    const number = typeof n === 'number' ? n : Number(str(n));
    return Number.isFinite(number) && str(n) !== '' ? number.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB') : '';
  };
  const min = format(value.minValue);
  const max = format(value.maxValue);
  const single = format(value.value);
  const amount = min && max && min !== max ? `${min}–${max}` : min || max || single;
  if (!amount) return '';
  const currency = str(salary.currency);
  const unit = SALARY_UNITS[lang][str(value.unitText).toUpperCase()];
  return [amount, currency].filter(Boolean).join(' ') + (unit ? ` / ${unit}` : '');
}

/** Adresse stable de l'annonce : l'identifiant de l'offre, sans les paramètres de suivi ni de liste de résultats. */
export function cleanOfferUrl(raw: string, canonical = ''): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  const host = url.hostname;
  if (/(^|\.)linkedin\./.test(host)) {
    const id = url.searchParams.get('currentJobId') ?? /\/jobs\/view\/(?:[^/]*-)?(\d+)/.exec(url.pathname)?.[1];
    if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
  }
  if (/(^|\.)indeed\./.test(host)) {
    const id = url.searchParams.get('vjk') ?? url.searchParams.get('jk');
    if (id) return `${url.origin}/viewjob?jk=${id}`;
  }
  if (canonical) {
    try {
      const canon = new URL(canonical, url);
      if (canon.hostname === host && canon.pathname !== '/') url = canon;
    } catch {
      // lien canonique invalide : on garde l'adresse de la page
    }
  }
  for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  url.hash = '';
  return url.toString();
}

export function sourceOf(url: string): string {
  if (!URL.canParse(url)) return '';
  const host = hostname(url);
  return SOURCES.find(([re]) => re.test(host))?.[1] ?? host;
}

function workModeOf(posting: Json | null, workplace: string): string {
  if (posting && /TELECOMMUTE/i.test(str(posting.jobLocationType))) return 'remote';
  return workplace;
}

function postingDeadline(posting: Json | null): string {
  return /^(\d{4}-\d{2}-\d{2})/.exec(posting ? str(posting.validThrough) : '')?.[1] ?? '';
}

/** « Stage Data | Acme | LinkedIn » : le premier morceau d'un titre de page, sans le nom du site. */
function titleHead(title: string): string {
  return title.split(/\s+[|\u2013\u2014-]\s+/)[0]?.trim() ?? '';
}

/** Interprète la page : JSON-LD d'abord (le plus fiable), puis les champs propres au site, puis les métadonnées. */
export function snapshotToDraft(snapshot: PageSnapshot, lang: Lang = 'fr'): OfferDraft {
  const posting = findJobPosting(snapshot.jsonLd);
  const organization = posting?.hiringOrganization;
  const company = (isObject(organization) ? str(organization.name) : str(organization)) || snapshot.site.company || '';
  const position = (posting ? str(posting.title) : '') || snapshot.site.title || snapshot.h1 || titleHead(snapshot.meta['og:title'] ?? snapshot.title);
  const description = posting ? htmlToText(str(posting.description)) : snapshot.site.description || snapshot.meta['og:description'] || snapshot.meta.description || '';
  const notes = [snapshot.selection, truncate(description, NOTES_MAX)].filter(Boolean).join('\n\n');
  const url = cleanOfferUrl(snapshot.url, snapshot.meta.canonical);
  return {
    company: truncate(company, 200),
    position: truncate(htmlToText(position), 300),
    location: (posting ? postingLocation(posting) : '') || snapshot.site.location.split(/\s+·\s+/)[0]!.trim(),
    url,
    source: sourceOf(url),
    workMode: workModeOf(posting, snapshot.site.workplace),
    salary: posting ? postingSalary(posting, lang) : '',
    deadline: postingDeadline(posting),
    notes,
  };
}

import { addDays, isoDate, toLocalISODate } from '../dates';
import { normalizeText } from '../text';
import { LEGACY_COLUMNS, type Pipeline } from '../pipeline';
import { monthIndex } from '../months';
import type { WorkMode } from '../work';

/* ----------------------------- Texte ----------------------------- */

export function toText(value: unknown, max: number): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : toLocalISODate(value);
  if (Array.isArray(value)) return toText(value.map((v) => toText(v, max)).join(', '), max);
  if (typeof value === 'object') return '';
  return String(value).trim().slice(0, max);
}

/* ----------------------------- Statut ---------------------------- */

/** Colonnes d'origine, reconnues par leurs synonymes usuels. */
type BuiltinId =
  | 'to_sort' | 'idea' | 'to_apply' | 'applied' | 'screening'
  | 'interview' | 'offer' | 'accepted' | 'rejected' | 'withdrawn';

const STATUS_EXACT: Readonly<Record<string, BuiltinId>> = {
  'a trier': 'to_sort', 'to sort': 'to_sort', 'non trie': 'to_sort', 'non triee': 'to_sort', inbox: 'to_sort',
  idee: 'idea', idea: 'idea', wishlist: 'idea', 'a voir': 'idea', prospect: 'idea', repere: 'idea', interessant: 'idea',
  'a postuler': 'to_apply', 'to apply': 'to_apply', todo: 'to_apply', 'a faire': 'to_apply', prevu: 'to_apply',
  brouillon: 'to_apply', draft: 'to_apply', 'a envoyer': 'to_apply', 'en preparation': 'to_apply',
  postule: 'applied', postulee: 'applied', applied: 'applied', envoye: 'applied', envoyee: 'applied',
  sent: 'applied', submitted: 'applied', 'en attente': 'applied', attente: 'applied', pending: 'applied',
  'en cours': 'applied', candidature: 'applied', 'candidature envoyee': 'applied',
  relance: 'applied', relancee: 'applied', 'follow up': 'applied', 'followed up': 'applied',
  entretien: 'interview', entretiens: 'interview', interview: 'interview', rdv: 'interview',
  'rendez vous': 'interview', convoque: 'interview',
  'premiers tests': 'screening', 'premier test': 'screening', tests: 'screening', test: 'screening',
  'test technique': 'screening', 'test en ligne': 'screening', preselection: 'screening', screening: 'screening',
  assessment: 'screening',
  offre: 'offer', offer: 'offer', proposition: 'offer', 'offre recue': 'offer',
  accepte: 'accepted', acceptee: 'accepted', accepted: 'accepted', signe: 'accepted', valide: 'accepted',
  retenu: 'accepted', embauche: 'accepted', ok: 'accepted',
  refus: 'rejected', refuse: 'rejected', rejetee: 'rejected', rejete: 'rejected', refusee: 'rejected', rejected: 'rejected', rejet: 'rejected',
  'non retenu': 'rejected', negatif: 'rejected', ko: 'rejected', declined: 'rejected', refused: 'rejected',
  abandon: 'withdrawn', abandonne: 'withdrawn', abandonnee: 'withdrawn', withdrawn: 'withdrawn',
  annule: 'withdrawn', desiste: 'withdrawn', 'sans suite': 'withdrawn', 'sans reponse': 'withdrawn',
};

/**
 * Recherche par mots-clés, dans l'ordre : négations d'abord ("non retenu" ≠ "retenu"),
 * et « À postuler » avant « Postulée » ("à postuler" contient "postul").
 */
const STATUS_KEYWORDS: readonly [BuiltinId, readonly string[]][] = [
  ['rejected', ['refus', 'non retenu', 'rejet', 'reject', 'negati', 'declin']],
  ['withdrawn', ['abandon', 'annul', 'desist', 'sans suite', 'withdraw']],
  ['accepted', ['accept', 'signe', 'embauch']],
  ['offer', ['offre', 'offer', 'proposition']],
  ['interview', ['entretien', 'interview', 'rdv', 'rendez vous']],
  ['screening', ['premiers tests', 'premier test', 'test technique', 'test en ligne', 'preselect', 'screening', 'assessment']],
  ['to_apply', ['a postuler', 'a envoyer', 'pas encore', 'non envoy', 'pas envoy', 'non postul', 'pas postul', 'prepar', 'to apply']],
  ['applied', ['postul', 'envoy', 'attente', 'applied', 'submit', 'relanc', 'follow']],
  ['idea', ['idee', 'idea', 'wishlist']],
  ['to_sort', ['a trier', 'non tri', 'to sort']],
];

function parseBuiltinStatus(norm: string): BuiltinId | null {
  if (Object.hasOwn(STATUS_EXACT, norm)) return STATUS_EXACT[norm];
  return STATUS_KEYWORDS.find(([, keywords]) => keywords.some((k) => norm.includes(k)))?.[0] ?? null;
}

/**
 * Identifiant de la colonne correspondant à un statut écrit librement, ou null.
 * Les noms des colonnes de l'utilisateur priment sur les synonymes ; si la colonne d'origine
 * a été supprimée ou a changé de sens, on prend la première colonne de la même phase.
 */
export function parseStatus(value: unknown, pipeline: Pipeline): string | null {
  const raw = toText(value, 100);
  if (pipeline.isVisible(raw)) return raw;
  const norm = normalizeText(raw);
  if (norm === '') return null;
  const named = pipeline.columns.find((c) => normalizeText(c.label) === norm);
  if (named) return named.id;
  const builtin = parseBuiltinStatus(norm);
  if (builtin === null) return null;
  const phase = LEGACY_COLUMNS.find((c) => c.id === builtin)?.phase ?? 'prospect';
  if (pipeline.isVisible(builtin) && pipeline.phaseOf(builtin) === phase) return builtin;
  return pipeline.inPhase(phase)[0]?.id ?? null;
}

/* ----------------------------- Dates ----------------------------- */

export interface ParsedValue<T> {
  value: T;
  invalid: boolean;
}

/** Numéro de jour d'Excel (1 = 1er janvier 1900, décalé d'un jour par son 29 février 1900) ; plage 1954-2118. */
function fromExcelSerial(serial: number): string | null {
  return serial < 20_000 || serial > 80_000 ? null : addDays('1899-12-30', Math.floor(serial));
}

function fromDateString(raw: string): string | null {
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(raw);
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(raw);
  if (m) return isoDate(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})$/.exec(normalizeText(raw));
  if (m && monthIndex(m[2]!) >= 0) return isoDate(Number(m[3]), monthIndex(m[2]!) + 1, Number(m[1]));
  if (/^\d+(\.\d+)?$/.test(raw)) return fromExcelSerial(Number(raw));
  return null;
}

export function parseDate(value: unknown): ParsedValue<string | null> {
  if (value === null || value === undefined || value === '') return { value: null, invalid: false };
  if (value instanceof Date) {
    const ok = !Number.isNaN(value.getTime());
    return { value: ok ? toLocalISODate(value) : null, invalid: !ok };
  }
  if (typeof value === 'number') {
    const iso = fromExcelSerial(value);
    return { value: iso, invalid: iso === null };
  }
  const raw = toText(value, 100);
  if (raw === '') return { value: null, invalid: false };
  const iso = fromDateString(raw);
  return { value: iso, invalid: iso === null };
}

/* ----------------------------- Intérêt --------------------------- */

const INTEREST_WORDS: readonly [string, number][] = [
  ['tres haute', 5], ['tres forte', 5], ['top', 5], ['excellent', 5],
  ['tres basse', 1], ['tres faible', 1],
  ['haute', 4], ['high', 4], ['forte', 4], ['elevee', 4],
  ['moyenne', 3], ['moyen', 3], ['medium', 3], ['normale', 3],
  ['basse', 2], ['low', 2], ['faible', 2],
];

/** Ramène une note sur 5, arrondie à la demi-étoile (accepte 1-5, 1-10 ou une fraction explicite "8/10"). */
function scaleInterest(n: number, outOf?: number): number | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  let scaled: number;
  if (outOf !== undefined) {
    if (outOf <= 0 || n > outOf) return null;
    scaled = (n / outOf) * 5;
  } else if (n <= 5) {
    scaled = n;
  } else if (n <= 10) {
    scaled = n / 2;
  } else {
    return null;
  }
  return Math.min(5, Math.max(1, Math.round(scaled * 2) / 2));
}

export function parseInterest(value: unknown): number | null {
  if (typeof value === 'number') return scaleInterest(value);
  const raw = toText(value, 50);
  if (raw === '') return null;
  const stars = raw.match(/[★\u2B50*]/g);
  if (stars && raw.replace(/[★\u2B50*☆\s]/g, '') === '') return scaleInterest(stars.length);
  const fraction = /^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)$/.exec(raw);
  if (fraction) return scaleInterest(Number(fraction[1].replace(',', '.')), Number(fraction[2]));
  if (/^\d+(?:[.,]\d+)?$/.test(raw)) return scaleInterest(Number(raw.replace(',', '.')));
  const norm = normalizeText(raw);
  return INTEREST_WORDS.find(([word]) => norm.includes(word))?.[1] ?? null;
}

/* ----------------------------- Divers ---------------------------- */

export interface ListLimits {
  /** Nombre maximal d'éléments. */
  items: number;
  /** Longueur maximale d'un élément. */
  length: number;
}

const TAG_LIMITS: ListLimits = { items: 20, length: 40 };

export function parseTags(value: unknown, limits = TAG_LIMITS): string[] {
  const parts = Array.isArray(value) ? value.map((v) => toText(v, 200)) : toText(value, 2000).split(/[,;|\n]/);
  const tags = parts.map((t) => t.trim().replace(/^#/, '').slice(0, limits.length).trim()).filter((t) => t !== '');
  const seen = new Set<string>();
  return tags.filter((t) => {
    const key = normalizeText(t);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limits.items);
}

export function parseWorkMode(value: unknown): WorkMode | '' {
  const norm = normalizeText(toText(value, 100));
  if (norm === '') return '';
  if (/hybri|partiel|mixte/.test(norm)) return 'hybrid';
  if (/remote|teletravail|distance/.test(norm)) return 'remote';
  if (/presentiel|bureau|site/.test(norm)) return 'onsite'; // « site » couvre aussi « sur site », « onsite »…
  return '';
}

export function parseUrl(value: unknown): ParsedValue<string> {
  const raw = toText(value, 2000);
  if (raw === '') return { value: '', invalid: false };
  if (/^https?:\/\/\S+$/i.test(raw)) return { value: raw, invalid: false };
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(raw)) return { value: `https://${raw}`, invalid: false };
  return { value: '', invalid: true };
}

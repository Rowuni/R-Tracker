import { z } from 'zod';
import { LANGUAGES, translate, type Language } from './i18n';
import { normalizeText } from './text';
import { WORK_MODES } from './work';

export const CONTRACTS = ['internship', 'apprenticeship', 'permanent', 'fixed_term', 'freelance'] as const;
export type Contract = (typeof CONTRACTS)[number];
export const CONTRACT_LABELS: Readonly<Record<Contract, string>> = {
  internship: 'Stage',
  apprenticeship: 'Alternance',
  permanent: 'CDI',
  fixed_term: 'CDD',
  freelance: 'Freelance',
};

export const COMPANY_TYPES = ['startup', 'sme', 'large', 'consulting', 'public', 'nonprofit'] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];
export const COMPANY_TYPE_LABELS: Readonly<Record<CompanyType, string>> = {
  startup: 'Start-up',
  sme: 'PME / ETI',
  large: 'Grand groupe',
  consulting: 'Conseil / ESN',
  public: 'Public / Recherche',
  nonprofit: 'Association / ONG',
};

export const TRANSPORTS = ['walk', 'bike', 'transit', 'car'] as const;
export type Transport = (typeof TRANSPORTS)[number];
export const TRANSPORT_LABELS: Readonly<Record<Transport, string>> = {
  walk: 'À pied',
  bike: 'Vélo',
  transit: 'Transports en commun',
  car: 'Voiture',
};

/** Trajet maximum pour un aller, en minutes. */
export const TRAVEL_TIMES = [15, 30, 45, 60, 90, 120] as const;
export type TravelTime = (typeof TRAVEL_TIMES)[number];

/** « 45 min », « 1 h 30 » : la même écriture en français et en anglais. */
export function formatTravelTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest === 0 ? '' : ` ${String(rest).padStart(2, '0')}`}`;
}

/** Le métier n'en fait pas partie : c'est le point de départ de la recherche, pas un critère à pondérer. */
export const CRITERIA = ['sectors', 'city', 'workMode', 'dates', 'salary', 'companyTypes'] as const;
export type Criterion = (typeof CRITERIA)[number];
export const CRITERION_LABELS: Readonly<Record<Criterion, string>> = {
  city: 'Votre ville',
  workMode: 'Télétravail',
  dates: 'Dates et durée',
  salary: 'Rémunération',
  companyTypes: 'Type d’entreprise',
  sectors: 'Secteur d’activité',
};

/** 0 = sans importance … 3 = important (autant de points), 4 = obligatoire. */
export const IMPORTANCE_LEVELS = [0, 1, 2, 3, 4] as const;
export type Importance = (typeof IMPORTANCE_LEVELS)[number];
export const MANDATORY: Importance = 4;
export const IMPORTANCE_LABELS: Readonly<Record<Importance, string>> = {
  0: 'Peu importe',
  1: 'Un plus',
  2: 'Souhaité',
  3: 'Important',
  4: 'Obligatoire',
};

const text = (max: number) => z.string().trim().max(max, `${max} caractères maximum`);
export const PROFILE_LIST_LIMITS = { items: 30, length: 80 } as const;
const list = z.array(text(PROFILE_LIST_LIMITS.length).min(1)).max(PROFILE_LIST_LIMITS.items, `${PROFILE_LIST_LIMITS.items} éléments maximum`);
const importance = z.literal(IMPORTANCE_LEVELS);

export const MIN_OFFERS = 5;
export const MAX_OFFERS = 50;

const EXTRA_MAX = 7000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const LEGACY_NOTES = { topics: 'Sujets et compétences : {0}', locations: 'Autres lieux possibles : {0}' } as const;

const addExtra = (profile: Record<string, unknown>, note: string, items: readonly string[]): unknown =>
  items.length === 0 ? profile.extra : [profile.extra, translate('fr', note, items.join(', '))].filter(Boolean).join('\n');

const notePrefix = (line: string, note: string): string | null =>
  LANGUAGES.map((lang) => translate(lang, note, '')).find((prefix) => line.startsWith(prefix)) ?? null;

export function localizeLegacyNotes(profile: SearchProfile, lang: Language): SearchProfile {
  const extra = profile.extra.split('\n').map((line) => {
    for (const note of Object.values(LEGACY_NOTES)) {
      const prefix = notePrefix(line, note);
      if (prefix !== null) return translate(lang, note, line.slice(prefix.length));
    }
    return line;
  }).join('\n');
  return extra === profile.extra ? profile : { ...profile, extra };
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** Trois niveaux avant : « Important » et « Indispensable » gardent leur sens. */
const LEGACY_LEVELS: Readonly<Record<string, Importance>> = { 2: 3, 3: 4 };

/** Les sujets, trop proches du métier et du secteur, rejoignent les précisions. */
function withoutTopics({ topics, ...profile }: Record<string, unknown>): Record<string, unknown> {
  const subjects = strings(topics);
  const upgraded = strings(profile.roles).length === 0
    ? { ...profile, roles: subjects }
    : { ...profile, extra: addExtra(profile, LEGACY_NOTES.topics, subjects) };
  if (!isRecord(profile.weights)) return upgraded;
  const { roles: _roles, topics: _topics, ...weights } = profile.weights;
  return { ...upgraded, weights: Object.fromEntries(Object.entries(weights).map(([c, level]) => [c, LEGACY_LEVELS[String(level)] ?? level])) };
}

export function upgradeProfile(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  let profile = raw;
  if ('contract' in profile && !('contracts' in profile)) {
    const { contract, ...rest } = profile;
    profile = { ...rest, contracts: [contract] };
  }
  if ('topics' in profile) profile = withoutTopics(profile);
  if ('locations' in profile && !('city' in profile)) {
    const { locations, ...rest } = profile;
    const [city = '', ...others] = strings(locations);
    profile = { ...rest, city, transports: [], maxTravelMinutes: null, extra: addExtra(rest, LEGACY_NOTES.locations, others) };
    if (isRecord(rest.weights) && 'locations' in rest.weights) {
      const { locations: weight, ...weights } = rest.weights;
      profile = { ...profile, weights: { ...weights, city: weight } };
    }
  }
  return profile;
}

const currentProfileSchema = z.object({
  /** Vide : tous types de contrat. */
  contracts: z.array(z.enum(CONTRACTS)).max(CONTRACTS.length),
  background: text(500),
  roles: list,
  city: text(80),
  transports: z.array(z.enum(TRANSPORTS)).max(TRANSPORTS.length),
  maxTravelMinutes: z.literal(TRAVEL_TIMES).nullable(),
  workModes: z.array(z.enum(WORK_MODES)).max(WORK_MODES.length),
  startDate: text(80),
  duration: text(80),
  salary: text(80),
  companyTypes: z.array(z.enum(COMPANY_TYPES)).max(COMPANY_TYPES.length),
  sectors: list,
  exclusions: list,
  languages: list,
  sources: list,
  extra: text(EXTRA_MAX),
  offerCount: z.number().int().min(MIN_OFFERS).max(MAX_OFFERS),
  weights: z.object(
    Object.fromEntries(CRITERIA.map((c) => [c, importance])) as Record<Criterion, typeof importance>,
  ),
});
/** Accepte aussi les profils et sauvegardes des versions antérieures. */
export const searchProfileSchema = z.preprocess(upgradeProfile, currentProfileSchema);
export type SearchProfile = z.infer<typeof searchProfileSchema>;

export const DEFAULT_PROFILE: Readonly<SearchProfile> = {
  contracts: ['internship'],
  background: '',
  roles: [],
  city: '',
  transports: [],
  maxTravelMinutes: null,
  workModes: [],
  startDate: '',
  duration: '',
  salary: '',
  companyTypes: [],
  sectors: [],
  exclusions: [],
  languages: [],
  sources: [],
  extra: '',
  offerCount: 15,
  weights: {
    sectors: 2, city: 3, workMode: 1, dates: 3, salary: 1, companyTypes: 0,
  },
};

export function isProfileReady(profile: SearchProfile): boolean {
  return profile.roles.length > 0;
}

/** « Jeux vidéos » et « Jeu vidéo » désignent le même secteur. */
const singular = (value: string): string => normalizeText(value).split(' ').map((word) => word.replace(/[sx]$/, '')).join(' ');

/** Métiers saisis qui figurent aussi dans les secteurs, sauf si aucun autre ne resterait à chercher. */
export function rolesReadAsSectors(profile: SearchProfile): string[] {
  const sectors = new Set(profile.sectors.map(singular));
  const repeated = profile.roles.filter((role) => sectors.has(singular(role)));
  return repeated.length === profile.roles.length ? [] : repeated;
}

/** Les métiers à chercher vraiment. */
export function searchedRoles(profile: SearchProfile): string[] {
  const repeated = rolesReadAsSectors(profile);
  return profile.roles.filter((role) => !repeated.includes(role));
}

/** Les précisions, sans les anciens sujets que le métier ou le secteur disent déjà. */
export function usefulExtra(profile: SearchProfile): string {
  const known = new Set([...profile.roles, ...profile.sectors].map(singular));
  return profile.extra.split('\n').flatMap((line) => {
    const prefix = notePrefix(line, LEGACY_NOTES.topics);
    if (prefix === null) return [line];
    const topics = line.slice(prefix.length).split(', ').filter((topic) => !known.has(singular(topic)));
    return topics.length > 0 ? [prefix + topics.join(', ')] : [];
  }).join('\n').trim();
}

/** Un CDI n'a pas de durée. */
export function hasDuration(profile: SearchProfile): boolean {
  return profile.contracts.length !== 1 || profile.contracts[0] !== 'permanent';
}

const ANSWERS: Readonly<Record<Criterion, (p: SearchProfile) => boolean>> = {
  city: (p) => p.city !== '',
  workMode: (p) => p.workModes.length > 0,
  dates: (p) => p.startDate !== '' || p.duration !== '',
  salary: (p) => p.salary !== '',
  companyTypes: (p) => p.companyTypes.length > 0,
  sectors: (p) => p.sectors.length > 0,
};

/** Remplir un critère « Peu importe » le passe à « Un plus », sinon il serait ignoré. */
export function updateProfile(profile: SearchProfile, changes: Partial<SearchProfile>): SearchProfile {
  const next = { ...profile, ...changes };
  const raised = CRITERIA.filter((c) => profile.weights[c] === 0 && next.weights[c] === 0 && !ANSWERS[c](profile) && ANSWERS[c](next));
  if (raised.length === 0) return next;
  return { ...next, weights: { ...next.weights, ...Object.fromEntries(raised.map((c) => [c, 1])) } };
}

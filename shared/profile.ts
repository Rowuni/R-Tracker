import { z } from 'zod';
import { WORK_MODES } from './work';

/** Questionnaire « Ce que je cherche », enregistré une fois et réutilisé dans tous les prompts. */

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

/** Critères pondérables, dans l'ordre du questionnaire. */
export const CRITERIA = ['roles', 'topics', 'locations', 'workMode', 'dates', 'salary', 'companyTypes', 'sectors'] as const;
export type Criterion = (typeof CRITERIA)[number];
export const CRITERION_LABELS: Readonly<Record<Criterion, string>> = {
  roles: 'Métier ou domaine',
  topics: 'Sujets et compétences',
  locations: 'Lieu',
  workMode: 'Télétravail',
  dates: 'Dates et durée',
  salary: 'Rémunération',
  companyTypes: 'Type d’entreprise',
  sectors: 'Secteur d’activité',
};

/** 0 = sans importance … 3 = indispensable. */
export const IMPORTANCE_LEVELS = [0, 1, 2, 3] as const;
export type Importance = (typeof IMPORTANCE_LEVELS)[number];
export const IMPORTANCE_LABELS: Readonly<Record<Importance, string>> = {
  0: 'Peu importe',
  1: 'Un plus',
  2: 'Important',
  3: 'Indispensable',
};

const text = (max: number) => z.string().trim().max(max, `${max} caractères maximum`);
/** Limites des listes du profil (métiers, sujets, lieux…). */
export const PROFILE_LIST_LIMITS = { items: 30, length: 80 } as const;
const list = z.array(text(PROFILE_LIST_LIMITS.length).min(1)).max(PROFILE_LIST_LIMITS.items, `${PROFILE_LIST_LIMITS.items} éléments maximum`);
const importance = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

export const MIN_OFFERS = 5;
export const MAX_OFFERS = 50;

export const searchProfileSchema = z.object({
  contract: z.enum(CONTRACTS),
  /** Situation actuelle : formation, niveau, expérience. */
  background: text(500),
  roles: list,
  topics: list,
  locations: list,
  workModes: z.array(z.enum(WORK_MODES)).max(WORK_MODES.length),
  startDate: text(80),
  duration: text(80),
  salary: text(80),
  companyTypes: z.array(z.enum(COMPANY_TYPES)).max(COMPANY_TYPES.length),
  sectors: list,
  /** À écarter : entreprises, mots-clés, types de missions. */
  exclusions: list,
  languages: list,
  sources: list,
  extra: text(2000),
  offerCount: z.number().int().min(MIN_OFFERS).max(MAX_OFFERS),
  weights: z.object(
    Object.fromEntries(CRITERIA.map((c) => [c, importance])) as Record<Criterion, typeof importance>,
  ),
});
export type SearchProfile = z.infer<typeof searchProfileSchema>;

export const DEFAULT_PROFILE: Readonly<SearchProfile> = {
  contract: 'internship',
  background: '',
  roles: [],
  topics: [],
  locations: [],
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
    roles: 3, topics: 2, locations: 2, workMode: 1, dates: 2, salary: 1, companyTypes: 0, sectors: 0,
  },
};

/** Le profil contient de quoi lancer une recherche utile. */
export function isProfileReady(profile: SearchProfile): boolean {
  return profile.roles.length > 0 || profile.topics.length > 0;
}

const ANSWERS: Readonly<Record<Criterion, (p: SearchProfile) => boolean>> = {
  roles: (p) => p.roles.length > 0,
  topics: (p) => p.topics.length > 0,
  locations: (p) => p.locations.length > 0,
  workMode: (p) => p.workModes.length > 0,
  dates: (p) => p.startDate !== '' || p.duration !== '',
  salary: (p) => p.salary !== '',
  companyTypes: (p) => p.companyTypes.length > 0,
  sectors: (p) => p.sectors.length > 0,
};

/** Applique une saisie. Remplir un critère noté « Peu importe » le passe à « Un plus » : sinon la réponse serait ignorée. */
export function updateProfile(profile: SearchProfile, changes: Partial<SearchProfile>): SearchProfile {
  const next = { ...profile, ...changes };
  const raised = CRITERIA.filter((c) => profile.weights[c] === 0 && next.weights[c] === 0 && !ANSWERS[c](profile) && ANSWERS[c](next));
  if (raised.length === 0) return next;
  return { ...next, weights: { ...next.weights, ...Object.fromEntries(raised.map((c) => [c, 1])) } };
}

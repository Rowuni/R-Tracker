import type { Contract } from '@shared/profile';
import { WORK_MODES, type WorkMode } from '@shared/work';
import { findTown, nearestTown, type Town } from './towns';

/** Ce que l'on cherche aux bornes du centre d'emploi. */
export interface Search {
  role: string;
  city: string;
  /** Aucun : tous les types d'offres. */
  contracts: readonly Contract[];
  /** Aucun : sur place comme à distance. */
  modes: readonly WorkMode[];
}

/** Ce que l'adresse du site ne sait pas dire, et qu'il reste à choisir une fois dessus. */
export type Missing = 'city' | 'contracts' | 'modes';

interface Portal {
  name: string;
  color: string;
  /** Vrai si le site ne se laisse pas ouvrir sur une recherche : on arrive sur son accueil. */
  home?: true;
  open: (search: Search) => Visit;
}

interface Visit {
  url: string;
  missing: readonly Missing[];
  /** Contrats laissés de côté : ajoutés aux autres, ils videraient la recherche. */
  apart: readonly Contract[];
}

type Params = readonly (readonly [name: string, value: string])[];

interface Site {
  name: string;
  color: string;
  base: string;
  /** Nom du paramètre des mots cherchés. */
  words: string;
  /** Lieu : en toutes lettres, ou d'après la commune ; null si le site a besoin d'une commune que l'on ne connaît pas. */
  place: (city: string, town: Town | null) => Params | null;
  /** Sans lieu précisé ; rien, en général. */
  anywhere?: Params;
  /** Filtre du site pour ces contrats ; null s'il n'en a pas. Absent : c'est `say` qui les écrit. */
  contracts?: (contracts: readonly Contract[]) => Params | null;
  /** Filtre du site pour le télétravail ; null s'il n'en a pas. Absent : c'est `say` qui l'écrit. */
  modes?: (modes: readonly WorkMode[]) => Params | null;
  /** Mots de la recherche ; absent : le métier seul. */
  say?: (search: Search) => string;
  /** Contrats que le site ne sait pas chercher en même temps que les autres. */
  apart?: (contracts: readonly Contract[]) => readonly Contract[];
  /** Derniers arrangements avant d'écrire l'adresse. */
  pack?: (params: Params) => Params;
}

/** En français quelle que soit la langue de R-Tracker : ces sites le sont. */
const CONTRACT_WORDS: Readonly<Record<Contract, string>> = { internship: 'stage', apprenticeship: 'alternance', permanent: 'CDI', fixed_term: 'CDD', freelance: 'freelance' };
const MODE_WORDS: Readonly<Record<WorkMode, string>> = { onsite: 'présentiel', hybrid: 'hybride', remote: 'télétravail' };

type Codes<K extends string> = Partial<Record<K, readonly string[]>>;
/** Codes du site pour ces choix ; null dès qu'il en manque un, car le filtre cacherait les offres de ce type. */
function codesOf<K extends string>(codes: Codes<K>, choices: readonly K[]): string[] | null {
  const found = choices.map((choice) => codes[choice]);
  return found.every((code) => code !== undefined) ? [...new Set(found.flat())] : null;
}
/** Le même paramètre, répété pour chaque valeur. */
const repeated = <K extends string>(name: string, codes: Codes<K>) => (choices: readonly K[]): Params | null =>
  codesOf(codes, choices)?.map((code) => [name, code] as const) ?? null;

/** France Travail additionne les offres en CDI et en CDD ; tout autre contrat doit se chercher seul. */
function soloContracts(contracts: readonly Contract[]): readonly Contract[] {
  const mixed = contracts.filter((contract) => contract === 'permanent' || contract === 'fixed_term');
  return contracts.filter((contract) => !(mixed.length > 0 ? mixed : contracts.slice(0, 1)).includes(contract));
}
/** Ces mots y valent les filtres du site. */
const keywords = ({ role, contracts, modes }: Search) =>
  [role, ...contracts.map((contract) => CONTRACT_WORDS[contract]), ...(modes.length > 0 && !modes.includes('onsite') ? [MODE_WORDS.remote] : [])].filter(Boolean).join(' ');

/** Indeed range tous ses filtres dans un seul paramètre, avec ses codes internes. Sa virgule est protégée deux fois. */
const ATTRIBUTES = 'sc';
const attributes = <K extends string>(codes: Codes<K>) => (choices: readonly K[]): Params | null => {
  const found = codesOf(codes, choices)?.sort();
  return found ? [[ATTRIBUTES, `attr(${found.join('|')}${found.length > 1 ? '%2COR' : ''})`]] : null;
};
function packIndeed(params: Params): Params {
  const filters = params.filter(([name]) => name === ATTRIBUTES).map(([, value]) => value);
  return [...params.filter(([name]) => name !== ATTRIBUTES), ...(filters.length > 0 ? [[ATTRIBUTES, `0kf:${filters.join('')};`] as const] : [])];
}

const slug = ({ name, department }: Town) => `${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-')}-${department.toLowerCase()}`;

/** Une ville de banlieue se cherche avec sa grande ville, jusqu'à cette distance en kilomètres. */
const SUBURB = 20;

const LINKEDIN_FRANCE = '105015875';
/** Codes des agglomérations françaises sur LinkedIn. */
const LINKEDIN_AREAS: Readonly<Record<string, string>> = {
  Paris: '90009659', Colmar: '90009655', Metz: '90009656', Mulhouse: '90009657', Nancy: '90009658', Reims: '90009660',
  Strasbourg: '90009661', Troyes: '90009662', Angoulême: '90009663', Bayonne: '90009664', Bordeaux: '90009665', 'La Rochelle': '90009666',
  Limoges: '90009667', Pau: '90009668', Poitiers: '90009669', Annecy: '90009670', Chambéry: '90009671', 'Clermont-Ferrand': '90009672',
  Grenoble: '90009673', Lyon: '90009674', 'Saint-Étienne': '90009675', Valence: '90009676', Besançon: '90009677', Dijon: '90009678',
  Montbéliard: '90009679', Brest: '90009680', Lorient: '90009681', Rennes: '90009682', 'Saint-Brieuc': '90009683', 'Saint-Nazaire': '90009684',
  Tours: '90009685', 'Saint-Denis (974)': '90009686', Avignon: '90009687', Montpellier: '90009688', Nîmes: '90009689', Perpignan: '90009690',
  Toulouse: '90009691', Amiens: '90009692', Dunkerque: '90009693', Lens: '90009694', Lille: '90009695', Valenciennes: '90009696',
  Caen: '90009697', 'Le Havre': '90009698', Rouen: '90009699', Angers: '90009700', 'Le Mans': '90009701', Nantes: '90009702',
  Marseille: '90009703', Nice: '90009704', Toulon: '90009705',
};

const linkedinArea = (city: string) => {
  const town = findTown(city);
  return town && nearestTown(town, LINKEDIN_AREAS, SUBURB);
};
/** Sa nouvelle recherche se lit comme une phrase, et perd les filtres de l'ancienne. Seul le lieu garde un code. */
const phrase = ({ role, city, contracts, modes }: Search) =>
  [role, contracts.map((contract) => CONTRACT_WORDS[contract]).join(' ou '), modes.map((mode) => MODE_WORDS[mode]).join(' ou '), city && !linkedinArea(city) ? `à ${city}` : ''].filter(Boolean).join(' ');

/** JobTeaser donne à chaque ville un identifiant que l'on ne peut pas calculer : seules celles relevées sur le site sont ici. */
const jobteaserPlace = (lat: string, lng: string, label: string, location: string): Params => [['lat', lat], ['lng', lng], ['localized_location', label], ['location', location], ['radius', '30']];
const JOBTEASER_PLACES: Readonly<Record<string, Params>> = {
  Lille: jobteaserPlace('50.636565', '3.063528', 'Lille, Nord, France', 'France::Hauts-de-France::Nord::Lille::_bG9jYWxpdHk6ZnI6Y2l0eTpRaXozVDQ5aVkrYytMRFpsV00vVmlRRVNUMHc9'),
  Lyon: jobteaserPlace('45.757814', '4.832011', 'Lyon, Rhône, France', 'France::Auvergne-Rhône-Alpes::Rhône::Lyon::_bG9jYWxpdHk6ZnI6Y2l0eTp3MlM4Zlk2Zks0SU96blhXTFRxVWxiMjFuanc9'),
  Paris: jobteaserPlace('48.853495', '2.348391', 'Paris, France', 'France::Île-de-France::Paris::Paris::_bG9jYWxpdHk6ZnI6Y2l0eTpmemVIZnJnZDJQekhETTNCZXE0NlUyL3pFMG89'),
  Bordeaux: jobteaserPlace('44.841225', '-0.580036', 'Bordeaux, Gironde, France', 'France::Nouvelle-Aquitaine::Gironde::Bordeaux::_bG9jYWxpdHk6ZnI6Y2l0eTp4QTgwUm82NTAyYUJNR2JoVmplZUZqN3JnOVk9'),
  Marseille: jobteaserPlace('43.296399', '5.377789', 'Marseille, Bouches-du-Rhône, France', "France::Provence-Alpes-Côte d'Azur::Bouches-du-Rhône::Marseille::_bG9jYWxpdHk6ZnI6Y2l0eTpTTVA0NTBZdmNOREtWU2dkK05VcnJ3dzlKM1E9"),
  Rouen: jobteaserPlace('49.440459', '1.093966', 'Rouen, Seine-Maritime, France', 'France::Normandy::Seine-Maritime::Rouen::_bG9jYWxpdHk6ZnI6Y2l0eTpqeDg4a2EzSSt1MFI2VVd5QUZCclpmMCs4SDQ9'),
  Strasbourg: jobteaserPlace('48.584614', '7.750713', 'Strasbourg, Bas-Rhin, France', 'France::Grand Est::Bas-Rhin::Strasbourg::_bG9jYWxpdHk6ZnI6Y2l0eTpZVW9nRkxZWWdQM0hrRFVINFpmSUpYMEpRQWc9'),
  Nice: jobteaserPlace('43.700936', '7.268391', 'Nice, Alpes-Maritimes, France', "France::Provence-Alpes-Côte d'Azur::Alpes-Maritimes::Nice::_bG9jYWxpdHk6ZnI6Y2l0eTpvVE1TWVNvQy9lb1lJZUgvbFpUS0tXL0RuRjA9"),
  Nantes: jobteaserPlace('47.218637', '-1.554136', 'Nantes, Loire-Atlantique, France', 'France::Pays de la Loire::Loire-Atlantique::Nantes::_bG9jYWxpdHk6ZnI6Y2l0eTp2eGRoeGsxSDVwZTd3U0ZseUlDc1BIcHo3Vjg9'),
  Montpellier: jobteaserPlace('43.611242', '3.876734', 'Montpellier, Hérault, France', 'France::Occitania::Hérault::Montpellier::_bG9jYWxpdHk6ZnI6Y2l0eTp2V0E4N1p3Z1IzVjFSTVJwWTBRWFpFR1FvRms9'),
  Toulouse: jobteaserPlace('43.604464', '1.444243', 'Toulouse, Haute-Garonne, France', 'France::Occitania::Haute-Garonne::Toulouse::_bG9jYWxpdHk6ZnI6Y2l0eTpmdXgxWjN5VkJJNkhPdFRqVmdkak9LVnJiUlU9'),
  Angers: jobteaserPlace('47.473988', '-0.551559', 'Angers, Maine-et-Loire, France', 'France::Pays de la Loire::Maine-et-Loire::Angers::_bG9jYWxpdHk6ZnI6Y2l0eTpIWVUrK1l1aUQ2MHZLc05wcExpNTVPc1NKUk09'),
  Limoges: jobteaserPlace('45.835424', '1.264485', 'Limoges, Haute-Vienne, France', 'France::Nouvelle-Aquitaine::Haute-Vienne::Limoges::_bG9jYWxpdHk6ZnI6Y2l0eTpjQ0hGdkZGUGVRWkczVHZibG1LWnY4ZWdQejQ9'),
  Perpignan: jobteaserPlace('42.69853', '2.895312', 'Perpignan, Pyrénées-Orientales, France', 'France::Occitania::Pyrénées-Orientales::Perpignan::_bG9jYWxpdHk6ZnI6Y2l0eTo1UTliSytLU3k4VEMyUGRIb055eEI3a0I5Ymc9'),
  Brest: jobteaserPlace('48.391232', '-4.485114', 'Brest, Finistère, France', 'France::Brittany::Finistère::Brest::_bG9jYWxpdHk6ZnI6Y2l0eTppUXhpYjBubmhodmp1VFlNQVdrOGpzZ0g2UDA9'),
};

const SITES: readonly Site[] = [
  {
    name: 'LinkedIn', color: '#0a66c2', base: 'https://www.linkedin.com/jobs/search-results/', words: 'keywords', say: phrase,
    place: (city) => [['geoId', linkedinArea(city) ?? LINKEDIN_FRANCE]],
    anywhere: [['geoId', LINKEDIN_FRANCE]],
  },
  {
    name: 'Indeed', color: '#2557a7', base: 'https://fr.indeed.com/jobs', words: 'q',
    place: (city) => [['l', city]],
    contracts: attributes<Contract>({ internship: ['VDTG7'], apprenticeship: ['CPAHG'], permanent: ['5QWDV'], fixed_term: ['T9BXE'], freelance: ['ZG59D'] }),
    modes: attributes<WorkMode>({ remote: ['DSQF7'], hybrid: ['PAXZC'] }),
    pack: packIndeed,
  },
  {
    name: 'HelloWork', color: '#d8344a', base: 'https://www.hellowork.com/fr-fr/emploi/recherche.html', words: 'k',
    place: (city) => [['l', city]],
    contracts: repeated<Contract>('c', { internship: ['Stage'], apprenticeship: ['Alternance'], permanent: ['CDI'], fixed_term: ['CDD'], freelance: ['Independant', 'Freelance'] }),
    modes: repeated<WorkMode>('t', { onsite: ['Pas_teletravail'], hybrid: ['Partiel', 'Occasionnel'], remote: ['Complet'] }),
  },
  {
    name: 'France Travail', color: '#283276', base: 'https://candidat.francetravail.fr/offres/recherche', words: 'motsCles', say: keywords, apart: soloContracts,
    place: (_, town) => town && [['lieux', town.code], ['rayon', '10']],
  },
  {
    name: 'APEC', color: '#0b6e99', base: 'https://www.apec.fr/candidat/recherche-emploi.html/emploi', words: 'q',
    place: (_, town) => town && [['l', slug(town)]],
    contracts: repeated<Contract>('tc', { internship: ['stage'], apprenticeship: ['alternance'], permanent: ['cdi'], fixed_term: ['cdd'] }),
    modes: repeated<WorkMode>('teletravail', { onsite: ['pas-autorise'], hybrid: ['partiel', 'ponctuel'], remote: ['total'] }),
  },
  {
    name: 'JobTeaser', color: '#00866f', base: 'https://www.jobteaser.com/fr/job-offers', words: 'q',
    place: (_, town) => town && nearestTown(town, JOBTEASER_PLACES, SUBURB),
    contracts: repeated<Contract>('contract', { internship: ['internship'], apprenticeship: ['alternating'], permanent: ['cdi'], fixed_term: ['cdd'], freelance: ['freelance'] }),
    modes: repeated<WorkMode>('remote_types', { hybrid: ['remote_partial'], remote: ['remote_full'] }),
  },
];

/** La virgule se lit telle quelle dans une adresse ; les parenthèses, pas partout. */
const encode = (value: string) => encodeURIComponent(value).replace(/%2C/g, ',').replace(/\(/g, '%28').replace(/\)/g, '%29');

const unfiltered = (): Params => [];

/** Les filtres du site d'abord ; ce qu'il n'a pas s'écrit dans la recherche, ou se signale. */
function openSite(site: Site, search: Search): Visit {
  const apart = site.apart?.(search.contracts) ?? [];
  const wanted: Search = {
    role: search.role.trim(), city: search.city.trim(), contracts: search.contracts.filter((contract) => !apart.includes(contract)),
    // Tout accepter revient à ne rien filtrer.
    modes: search.modes.length < WORK_MODES.length ? search.modes : [],
  };
  const { contracts = unfiltered, modes = unfiltered } = site;
  const filters: Readonly<Record<Missing, Params | null>> = {
    city: wanted.city ? site.place(wanted.city, findTown(wanted.city)) : (site.anywhere ?? []),
    contracts: wanted.contracts.length > 0 ? contracts(wanted.contracts) : [],
    modes: wanted.modes.length > 0 ? modes(wanted.modes) : [],
  };
  const params: Params = [[site.words, site.say?.(wanted) ?? wanted.role], ...Object.values(filters).flatMap((found) => found ?? [])];
  return {
    url: `${site.base}?${(site.pack?.(params) ?? params).map(([name, value]) => `${name}=${encode(value)}`).join('&')}`,
    missing: (Object.keys(filters) as Missing[]).filter((each) => !filters[each]),
    apart,
  };
}

const portal = (site: Site): Portal => ({ name: site.name, color: site.color, open: (search) => openSite(site, search) });
const [linkedin, indeed, ...others] = SITES.map(portal);
/** Sites d'offres proposés aux bornes, ouverts directement sur la recherche. */
export const PORTALS: readonly Portal[] = [
  linkedin, indeed,
  // Sa page de recherche refuse les navigateurs intégrés (erreur 403) : on ouvre l'accueil.
  { name: 'Welcome to the Jungle', color: '#c98a00', home: true, open: () => ({ url: 'https://www.welcometothejungle.com/fr', missing: [], apart: [] }) },
  ...others,
];

import { translator, type Language } from '../i18n';
import { CONTRACT_LABELS, PROFILE_LIST_LIMITS, type SearchProfile } from '../profile';
import { normalizeText } from '../text';
import { isContact, stripContact } from './contact';
import { hasDate, withoutDates } from './dates';
import type { CvContent } from './model';
import { contentOf, isIntro, parseCv, type CvLine } from './parse';
import { hasJob, soughtContracts, titleRole } from './title';

export type ProposalField = 'roles' | 'contracts' | 'background' | 'languages' | 'city';

export interface Proposal {
  field: ProposalField;
  /** Valeurs trouvées, à afficher. */
  values: string[];
  /** same : le profil le dit déjà. full : la liste du profil n'a plus de place. */
  effect: 'fill' | 'add' | 'replace' | 'same' | 'full';
  /** Ce que le profil contient déjà, quand il sera remplacé ou complété. */
  current: string[];
  changes: Partial<SearchProfile>;
}

const LANGUAGE_NAMES: readonly [fr: string, en: string, others?: string][] = [
  ['Français', 'French'], ['Anglais', 'English'], ['Espagnol', 'Spanish'], ['Allemand', 'German'], ['Italien', 'Italian'],
  ['Portugais', 'Portuguese'], ['Arabe', 'Arabic'], ['Chinois', 'Chinese', 'mandarin'], ['Japonais', 'Japanese'], ['Coréen', 'Korean'],
  ['Russe', 'Russian'], ['Ukrainien', 'Ukrainian'], ['Polonais', 'Polish'], ['Roumain', 'Romanian'], ['Néerlandais', 'Dutch'],
  ['Turc', 'Turkish'], ['Grec', 'Greek'], ['Suédois', 'Swedish'], ['Danois', 'Danish'], ['Norvégien', 'Norwegian'], ['Finnois', 'Finnish'],
  ['Tchèque', 'Czech'], ['Hongrois', 'Hungarian'], ['Hébreu', 'Hebrew'], ['Persan', 'Persian'], ['Hindi', 'Hindi'], ['Vietnamien', 'Vietnamese'],
  ['Catalan', 'Catalan'], ['Tamoul', 'Tamil'], ['Wolof', 'Wolof'],
];
const languageForms = LANGUAGE_NAMES.map((names) => names.filter((name) => name !== undefined).map(normalizeText));

/** Les grandes villes s'écrivent souvent sans code postal. */
const CITIES = new Map([
  'Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes', 'Reims', 'Toulon', 'Saint-Étienne',
  'Le Havre', 'Grenoble', 'Dijon', 'Angers', 'Villeurbanne', 'Nîmes', 'Clermont-Ferrand', 'Aix-en-Provence', 'Le Mans', 'Brest', 'Tours', 'Amiens', 'Limoges',
  'Annecy', 'Metz', 'Besançon', 'Perpignan', 'Orléans', 'Rouen', 'Caen', 'Nancy', 'Mulhouse', 'Avignon', 'Poitiers', 'La Rochelle', 'Pau', 'Versailles',
  'Bruxelles', 'Liège', 'Genève', 'Lausanne', 'Luxembourg', 'Montréal', 'Québec', 'London', 'Dublin', 'Berlin', 'Barcelona', 'Madrid', 'Amsterdam',
  'Anvers', 'Antwerpen', 'Gand', 'Gent', 'Charleroi', 'Namur', 'Mons', 'Bruges', 'Louvain', 'Louvain-la-Neuve', 'Brussels',
].map((city) => [normalizeText(city), city]));

/** Des mots à majuscule, reliés par « sur », « en »… : « 01000 Bourg-en-Bresse », « 85000 La Roche sur Yon ». Quatre chiffres en Belgique et en Suisse, sauf une année. */
const POSTAL_CITY = /(?<!\d)(?:\d{5}|(?!19|20)\d{4})\s+(\p{Lu}[\p{L}'’]*(?:[ -](?:(?:le|la|les|en|sur|sous|lès|de|du|des|aux?)[ -]){0,2}(?:[dl]['’])?\p{Lu}[\p{L}'’]*){0,5})/u;
const MAX_CITY = 80;
const MAX_BACKGROUND = 500;
const MAX_SKILLS = 220;

function titleCase(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** « Lyon Permis B » commence par une ville connue. */
function knownStart(name: string): string {
  const words = name.split(' ');
  const size = words.findIndex((_, i) => CITIES.has(normalizeText(words.slice(0, i + 1).join(' '))) && /^(?:\p{Lu}|$)/u.test(words[i + 1] ?? ''));
  return size === -1 ? name : words.slice(0, size + 1).join(' ');
}

function findCity(lines: readonly CvLine[]): string | null {
  const places = lines.filter((line) => !line.heading && (line.section === null || line.section === 'contact')).map(stripContact);
  for (const place of places) {
    const city = POSTAL_CITY.exec(place)?.[1].replace(/\s+(?:cedex|france)\b.*$/i, '').trim();
    if (city) return titleCase(knownStart(city)).slice(0, MAX_CITY);
  }
  for (const part of places.flatMap((place) => place.split(/[,|·•()/:]|\s-\s/))) {
    const city = CITIES.get(normalizeText(part.replace(/^\s*(?:B-)?\d{4}\s+/, '')));
    if (city) return city;
  }
  return null;
}

function findLanguages(lines: readonly CvLine[], lang: Language): string[] {
  const words = new Set(contentOf(lines, 'languages').flatMap((line) => normalizeText(line).split(' ')));
  return LANGUAGE_NAMES.filter((_, i) => languageForms[i].some((form) => words.has(form))).map(([fr, en]) => (lang === 'fr' ? fr : en));
}

/** Rang de la langue, quelle que soit celle dans laquelle son nom est écrit. */
const languageId = (name: string): string => {
  const index = languageForms.findIndex((forms) => forms.includes(normalizeText(name)));
  return index === -1 ? normalizeText(name) : String(index);
};

const DEGREE = /\b(?:master|licence|bachelor|bts|but|dut|doctorat|phd|mba|msc|bsc|ingenieure?|cap|bep|bac|baccalaureat|diplome|degree|titre professionnel|classe preparatoire)\b/;
const withoutLabel = (line: string): string => line.replace(/^[^:]{3,40}:\s*/, '');

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max + 1).replace(/[\s,;.]+\S*$/, '');
}

function summarize(lines: readonly CvLine[], lang: Language): string {
  const entry = (section: 'education' | 'experience', matches: (line: string) => boolean): string => {
    const content = contentOf(lines, section).filter((line) => withoutDates(line).length > 3);
    return withoutDates(content.find(matches) ?? content.find(hasDate) ?? content[0] ?? '');
  };
  const education = entry('education', (line) => DEGREE.test(normalizeText(line)));
  const experience = entry('experience', hasJob);
  const skills = clip(contentOf(lines, 'skills').map((line) => withoutDates(withoutLabel(line))).filter(Boolean).join(', '), MAX_SKILLS);
  const tr = translator(lang);
  return clip([
    clip([education, experience].filter(Boolean).join(', '), MAX_BACKGROUND - MAX_SKILLS - 30),
    skills && tr('Compétences : {0}', skills),
  ].filter(Boolean).join('. '), MAX_BACKGROUND);
}

const sameText = (a: string, b: string): boolean => normalizeText(a) === normalizeText(b);

function addTo(field: 'roles' | 'languages', found: readonly string[], profile: SearchProfile, idOf: (value: string) => string): Proposal | null {
  const current = profile[field];
  const values = found.map((value) => value.slice(0, PROFILE_LIST_LIMITS.length));
  if (values.length === 0) return null;
  const known = new Set(current.map(idOf));
  const missing = values.filter((value) => !known.has(idOf(value)));
  if (missing.length === 0) return { field, values, effect: 'same', current: [], changes: {} };
  const added = missing.slice(0, Math.max(0, PROFILE_LIST_LIMITS.items - current.length));
  if (added.length === 0) return { field, values: missing, effect: 'full', current: [], changes: {} };
  return { field, values: added, effect: current.length === 0 ? 'fill' : 'add', current: [...current], changes: { [field]: [...current, ...added] } };
}

function setText(field: 'background' | 'city', value: string | null, profile: SearchProfile): Proposal | null {
  if (!value) return null;
  const current = profile[field];
  if (sameText(current, value)) return { field, values: [value], effect: 'same', current: [], changes: {} };
  return { field, values: [value], effect: current === '' ? 'fill' : 'replace', current: current === '' ? [] : [current], changes: { [field]: value } };
}

function setContracts(lines: readonly CvLine[], profile: SearchProfile, lang: Language): Proposal | null {
  const contracts = soughtContracts(lines.filter(isIntro).map((line) => line.text).join(' '));
  if (contracts.length === 0) return null;
  const tr = translator(lang);
  const names = (list: readonly (typeof contracts)[number][]) => list.map((contract) => tr(CONTRACT_LABELS[contract]));
  const same = contracts.length === profile.contracts.length && contracts.every((contract) => profile.contracts.includes(contract));
  return {
    field: 'contracts', values: names(contracts), current: same ? [] : names(profile.contracts), changes: same ? {} : { contracts },
    effect: same ? 'same' : profile.contracts.length === 0 ? 'fill' : 'replace',
  };
}

/** Ce que le CV permet de compléter dans le profil. Rien n'est changé ici : la personne choisit. */
export function proposeProfile(cv: CvContent, profile: SearchProfile, lang: Language = 'fr'): Proposal[] {
  // Un texte caché ne décrit pas la personne.
  const lines = parseCv(cv).filter((_, index) => !cv.layout?.hidden.includes(index));
  const role = titleRole(lines);
  // Une adresse ou un téléphone n'ont rien à faire dans le profil, que l'IA reçoit.
  const background = summarize(lines.filter((line) => !isContact(line)), lang);
  return [
    addTo('roles', role ? [role] : [], profile, normalizeText),
    setContracts(lines, profile, lang),
    setText('background', background, profile),
    addTo('languages', findLanguages(lines, lang), profile, languageId),
    setText('city', findCity(lines), profile),
  ].filter((proposal) => proposal !== null);
}

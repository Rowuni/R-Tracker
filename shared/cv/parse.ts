import { normalizeText } from '../text';
import { hasDate } from './dates';
import type { CvContent } from './model';

export type CvSection = 'experience' | 'education' | 'skills' | 'languages' | 'projects' | 'profile' | 'contact' | 'other';

export interface CvLine {
  text: string;
  /** null : avant la première rubrique, là où se trouvent le nom et le titre. */
  section: CvSection | null;
  heading: boolean;
}

/** Mots qui désignent une rubrique, sans accents. */
const STRONG: Readonly<Record<CvSection, string>> = {
  experience: 'experience experiences stages alternances emplois employment career internships jobs carriere',
  education: 'formation formations qualifications etudes diplome diplomes education cursus scolarite studies degrees',
  skills: 'competence competences skill skills outils logiciels technologies tools informatique savoir expertise langages programming stack competencies connaissances atouts aptitudes qualites strengths',
  languages: 'langue langues language languages linguistique linguistiques linguistic',
  projects: 'projet projets project projects realisations portfolio',
  profile: 'profil profile propos about summary resume objectif objective presentation',
  contact: 'contact contacts coordonnees',
  other: 'centres interet interets interest interests loisirs hobbies activites activities benevolat volunteering references certification certifications distinctions awards publications divers associative associatives engagements engagement associatif passions sports voyages permis mobilite volunteer',
};
/** Ne décident que sans mot plus précis : « Parcours professionnel », mais « Compétences professionnelles ». */
const WEAK: Readonly<Partial<Record<CvSection, string>>> = {
  experience: 'professionnel professionnelle professionnels professionnelles professional work',
  education: 'academique academiques academic scolaire scolaires universitaire universitaires',
  contact: 'informations information',
};
const MODIFIERS = 'parcours technique techniques technical cle cles key principales principaux main personnel personnelle personnels personnelles personal background history hard soft informatiques vivantes faire etre vie centre details programmation autres other pro etrangeres superieures obtenus obtenues entreprise significatives significative recente recentes relevant selected previous recent additional initiale continue continues domaines transversales transversale metier metiers bureautiques bureautique comportementales relationnelles organisationnelles numeriques digitales generales specifiques complementaires anterieures pertinentes core main';
const IGNORED = new Set('a de d des du l la le les et en mes mon ma me moi my and of the'.split(' '));

const wordsTo = (words: Readonly<Partial<Record<CvSection, string>>>): Map<string, CvSection> =>
  new Map(Object.entries(words).flatMap(([section, list]) => list.split(' ').map((word) => [word, section as CvSection] as const)));
const strong = wordsTo(STRONG);
const weak = wordsTo(WEAK);
const known = new Set([...strong.keys(), ...weak.keys(), ...MODIFIERS.split(' ')]);

/** « E X P É R I E N C E S » : des lettres espacées pour la mise en forme. */
const isSpacedOut = (words: readonly string[]): boolean => words.length >= 5 && words.filter((word) => word.length === 1).length >= words.length * 0.6;
/** Pas les catégories d'un permis : « Permis A B C D E ». */
export const isSpaced = (line: string): boolean => !/permis|licen[cs]e/i.test(line) && isSpacedOut(line.split(/\s+/).filter((word) => /\p{L}/u.test(word)));

function joinSpacedLetters(words: string[]): string[] {
  if (!isSpacedOut(words)) return words;
  const split = (rest: string): string[] | null => {
    if (rest === '') return [];
    for (let size = rest.length; size > 0; size -= 1) {
      const word = rest.slice(0, size);
      const next = known.has(word) || IGNORED.has(word) ? split(rest.slice(size)) : null;
      if (next) return [word, ...next];
    }
    return null;
  };
  return split(words.join('')) ?? words;
}

const MAX_HEADING_CHARS = 60;

/** « 1. Expériences », « 01 Expériences », « II - Formation ». Pas « 3 projets ». */
const NUMBERING = /^\s*(?:\d{1,2}\s*[.):\u2013-]|0\d|[IVX]{1,4}\s*[.):\u2013-])\s*(?=\p{L})/u;
/** « Expériences 2022 - 2026 » */
const YEARS = /(?<!\d)(?:19|20)\d{2}(?!\d)/g;

export function headingOf(text: string): CvSection | null {
  if (text.length > MAX_HEADING_CHARS) return null;
  // « Expérience professionnelle (2 ans) »
  const plain = text.replace(/\s*\([^()]*\)\s*:?$/, '').replace(NUMBERING, '').replace(YEARS, '');
  const words = joinSpacedLetters(normalizeText(plain).split(' ')).filter((word) => word !== '' && !IGNORED.has(word));
  if (words.length === 0 || words.length > 5 || !words.every((word) => known.has(word))) return null;
  const first = (map: Map<string, CvSection>) => words.map((word) => map.get(word)).find((section) => section !== undefined);
  // Seul, « Professionnel » est plutôt un niveau de langue ou une fin de ligne.
  // « Compétences linguistiques » parle de langues.
  if (words.some((word) => strong.get(word) === 'languages')) return 'languages';
  return first(strong) ?? (words.length > 1 ? first(weak) : undefined) ?? (words.includes('parcours') ? 'experience' : null);
}

const LABELLED = /^([^:]{3,40}?)\s*:\s*\S/;

/** « Langues : français, anglais » : une rubrique sur une seule ligne. */
function inlineSection(text: string): CvSection | null {
  const label = LABELLED.exec(text)?.[1];
  const section = label === undefined ? null : headingOf(label);
  return section === 'languages' || section === 'skills' ? section : null;
}

/** Une accroche tient en quelques lignes sans date, avant un titre. Sinon, c'est la suite de la rubrique précédente. */
const MAX_OPENING_LINES = 6;

function startsWithIntro(lines: readonly string[], start: number): boolean {
  const length = lines.slice(start, start + MAX_OPENING_LINES + 1).findIndex((line) => headingOf(line) !== null);
  return length > 0 && !lines.slice(start, start + length).some(hasDate);
}

export function parseCv({ text, layout }: Pick<CvContent, 'text'> & { layout?: CvContent['layout'] }): CvLine[] {
  const all = text.split('\n');
  const column = layout?.columnStart ?? null;
  const opening = column !== null && startsWithIntro(all, column) ? column : null;
  let current: CvSection | null = null;
  return all.map((line, index) => {
    if (index === opening) current = null;
    const heading = headingOf(line);
    if (heading !== null) {
      current = heading;
      return { text: line, section: heading, heading: true };
    }
    return { text: line, section: inlineSection(line) ?? current, heading: false };
  });
}

/** « 2 », « Page 1/2 », « 1 sur 2 », « Camille Exemple - Page 2 ». */
export const isPageNumber = (line: string): boolean => /^(?:.{0,40}\s)?page\s*\d{1,2}(?:\s*(?:\/|sur|of)\s*\d{1,2})?$|^[-\u2013\s]*\d{1,2}(?:\s*(?:\/|sur|of)\s*\d{1,2})?[-\u2013\s]*$/i.test(line.trim());

export const contentOf = (lines: readonly CvLine[], section: CvSection): string[] =>
  lines.filter((line) => line.section === section && !line.heading).map((line) => line.text);

/** Le haut du CV : nom, titre, accroche. */
export const isIntro = ({ section, heading }: CvLine): boolean => !heading && (section === null || section === 'profile');

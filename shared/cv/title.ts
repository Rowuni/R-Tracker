import type { Contract } from '../profile';
import { normalizeText } from '../text';
import { isContact } from './contact';
import { hasDate } from './dates';
import type { CvLine } from './parse';

/** Débuts de mots fréquents dans un intitulé de poste, en français et en anglais, sans accents. */
const JOB = new RegExp(String.raw`\b(?:${[
  'developp', 'develop', 'ingenieu', 'engineer', 'analyst', 'technicien', 'technician', 'assistant', 'charge[es]? d', 'chef(?:fe)? d', 'cheffe? d',
  'responsable', 'manager', 'consultant', 'conseill', 'comptable', 'accountant', 'designer', 'graphist', 'redact', 'writer', 'journalist',
  'commercial', 'vendeu', 'sales', 'acheteu', 'buyer', 'juriste', 'avocat', 'lawyer', 'secretaire', 'administrat', 'gestionnaire', 'coordinat',
  'architect', 'scientist', 'chercheu', 'researcher', 'infirmi', 'nurse', 'aide soignant', 'pharmacien', 'psychologue', 'educat', 'enseignant',
  'professeur', 'teacher', 'formateu', 'animat', 'traduct', 'translator', 'cuisini', 'serveu', 'mecanicien', 'electricien', 'conducteu', 'logisticien',
  'auditeu', 'auditor', 'controleu', 'recruteu', 'recruiter', 'data', 'devops', 'product owner', 'scrum master', 'webmaster', 'community',
].join('|')})`);

const MAX_TITLE_CHARS = 80;

/** « Stage en », « Alternante » : le type de contrat ne fait pas partie du métier. */
const CONTRACT_PREFIX = /^(?:recherche\s+)?(?:un\s+|une\s+)?(?:stage|stagiaire|alternance|alternante?|apprentie?|intern(?:ship)?)\b(?:\s+de\s+\d+\s+mois)?(?:\s+(?:en|de|comme|as|in))?\s*[:|,-]?\s*/iu;
const SEPARATORS = /\s+[-|·•/\u2013\u2014]\s+|\s*[|•·,(]\s*/;

export const hasJob = (text: string): boolean => JOB.test(normalizeText(text));

/** Rang de la ligne de titre, sous le nom. */
export function titleIndex(lines: readonly CvLine[]): number | null {
  const end = lines.findIndex((line) => line.section !== null);
  const head = lines.slice(0, end === -1 ? 6 : Math.min(end, 6));
  const index = head.findIndex((line) => line.text.length <= MAX_TITLE_CHARS && hasJob(line.text) && !isContact(line) && !hasDate(line.text));
  return index === -1 ? null : index;
}

export function titleRole(lines: readonly CvLine[]): string | null {
  const index = titleIndex(lines);
  if (index === null) return null;
  const parts = lines[index].text.split(SEPARATORS).map((part) => part.replace(CONTRACT_PREFIX, '').trim());
  const role = parts.find((part) => hasJob(part));
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : null;
}

const CONTRACTS: readonly [Contract, RegExp][] = [
  ['internship', /\b(?:stage|internship)\b/],
  ['apprenticeship', /\b(?:alternance|apprentissage|apprenticeship|contrat pro)\b/],
  ['permanent', /\b(?:cdi|permanent)\b/],
  ['fixed_term', /\b(?:cdd|fixed term)\b/],
  ['freelance', /\bfreelance\b/],
];
const SEEKING = /\b(?:recherche|cherche|en quete|looking for|seeking)\b(.{0,80})/g;

/** Seulement ce que la personne dit chercher : « un stage de 4 mois » peut être une expérience passée. */
export function soughtContracts(intro: string): Contract[] {
  const wanted = [...normalizeText(intro).matchAll(SEEKING)].map((match) => match[1]).join(' ');
  return CONTRACTS.filter(([, pattern]) => pattern.test(wanted)).map(([contract]) => contract);
}

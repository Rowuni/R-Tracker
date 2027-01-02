import type { Language, Text } from '../i18n';
import type { SearchProfile } from '../profile';
import { lengthIssue, pageIssues } from './checks-page';
import { shortIssue, textIssues } from './checks-text';
import { say, type CvIssue, type CvLevel } from './issue';
import { countWords, type CvContent } from './model';
import { parseCv, type CvLine } from './parse';

export type { CvIssue, CvLevel, CvMark } from './issue';

export interface CvReview {
  lines: CvLine[];
  words: number;
  /** Les plus graves d'abord. */
  issues: CvIssue[];
  strengths: Text[];
}

const RANK: Readonly<Record<CvLevel, number>> = { danger: 0, warning: 1, tip: 2 };

/** Des règles simples, sans note : chaque remarque dit quoi changer. */
export function reviewCv(cv: CvContent, profile: SearchProfile, lang: Language = 'fr'): CvReview {
  const lines = parseCv(cv);
  const words = countWords(cv.text);
  const issues = [...pageIssues(cv, lines), lengthIssue(cv, words), ...textIssues({ cv, lines, profile, lang }), shortIssue(words)]
    .filter((issue) => issue !== null)
    .sort((a, b) => RANK[a.level] - RANK[b.level]);
  const fine = (...ids: string[]) => !issues.some((issue) => ids.includes(issue.id));
  const strengths = [
    fine('image', 'faint') && say('Texte lisible par une machine'),
    fine('sections', 'empty', 'spaced') && say('Rubriques reconnues'),
    fine('contact') && say('E-mail et téléphone trouvés'),
    fine('columns', 'grid') && say('Une seule colonne'),
    fine('length', 'short', 'two-pages') && say('Longueur adaptée'),
    // Mesuré seulement sur une page dessinée, ou dans un document Word.
    cv.layout !== null && fine('hidden', 'injection') && say('Aucun texte caché'),
  ].filter((strength) => strength !== false);
  return { lines, words, issues, strengths };
}

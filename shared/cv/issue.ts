import type { Text } from '../i18n';
import type { CvLine } from './parse';

/** danger : peut faire écarter le CV. warning : à corriger. tip : un détail, ou un choix à faire en connaissance de cause. */
export type CvLevel = 'danger' | 'warning' | 'tip';

/** Passage à surligner : toute la ligne, ou de `from` à `to`. */
export interface CvMark {
  line: number;
  from?: number;
  to?: number;
}

export interface CvIssue {
  id: string;
  level: CvLevel;
  title: Text;
  advice: Text;
  /** Vide si la remarque porte sur tout le CV. */
  marks: CvMark[];
  /** Page concernée, à partir de 0, quand aucune ligne ne la montre. */
  page?: number;
}

export type Arg = Text['args'][number];
export const say = (key: string, ...args: Arg[]): Text => ({ key, args });

export const linesWhere = (lines: readonly CvLine[], matches: (line: CvLine, index: number) => boolean): CvMark[] =>
  lines.flatMap((line, index) => (matches(line, index) ? [{ line: index }] : []));

export const marksOf = (indexes: readonly number[]): CvMark[] => indexes.map((line) => ({ line }));

/** Chaque passage trouvé par `pattern`, qui doit avoir le drapeau « g ». */
export const passages = (line: string, index: number, pattern: RegExp): CvMark[] =>
  [...line.matchAll(pattern)].map((match) => ({ line: index, from: match.index, to: match.index + match[0].length }));

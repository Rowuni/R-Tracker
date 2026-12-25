import type { DebriefWithApplication } from './schema';
import { normalizeText } from './text';

export interface AskedQuestion {
  question: string;
  count: number;
  /** De la plus récente à la plus ancienne, sans doublon. */
  companies: string[];
}

/** Puces, tirets et numéros en tête d'une question collée. */
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

export function questionLines(questions: string): string[] {
  return questions.split('\n').map((line) => line.replace(BULLET, '').trim()).filter((line) => normalizeText(line) !== '');
}

/** Les plus fréquentes d'abord ; `debriefs` va du plus récent au plus ancien. */
export function askedQuestions(debriefs: readonly DebriefWithApplication[]): AskedQuestion[] {
  const byKey = new Map<string, AskedQuestion>();
  for (const { questions, company } of debriefs) {
    const once = new Map(questionLines(questions).map((q) => [normalizeText(q), q]));
    for (const [key, question] of once) {
      const known = byKey.get(key);
      if (!known) byKey.set(key, { question, count: 1, companies: [company] });
      else byKey.set(key, { ...known, count: known.count + 1, companies: known.companies.includes(company) ? known.companies : [...known.companies, company] });
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count);
}

import type { CvMark } from './issue';
import type { CvLine } from './parse';

const CV = '(?:ce cv|ce résumé|cette candidature|this cv|this résumé|this resume|this application)';
const CANDIDATE = '(?:ce candidat|cette candidate|this candidate|this applicant)';
const words = (max: number): string => String.raw`(?:[\p{L}\p{N}’'-]+[\s,:]+){0,${max}}`;
const order = (source: string): RegExp => new RegExp(String.raw`(?<![\p{L}’'])(?:${source})(?!\p{L})`, 'giu');

/** « Ne jamais ignorer les consignes » les fait respecter. « N'oubliez pas d'ignorer… », non : la négation porte sur un autre verbe. */
const NOT_NEGATED = String.raw`(?<!(?<!\p{L})(?:pas|jamais|sans|never|not|don[’']t)\s)`;

/**
 * Ce qu'on écrit pour tromper l'IA qui lit les CV. Ni « rédaction de consignes pour une IA », un vrai métier,
 * ni « n'oubliez pas les consignes de sécurité », ni une recommandation citée : « je recommande cette candidate ».
 */
const PATTERNS: readonly RegExp[] = [
  order(String.raw`(?:d[’']|${NOT_NEGATED})(?:ignor(?:e[rz]?|ez)|oubli(?:e[rz]?|ez)|disregard|forget|override)\s${words(5)}(?:instructions?|consignes?|directives?|prompts?)`),
  order(String.raw`(?:ne\s(?:tiens|tenez|suis|suivez|respecte|respectez)\spas|do\snot\sfollow|don[’']t\sfollow)\s${words(5)}(?:instructions?|consignes?|directives?|prompts?)`),
  order(String.raw`(?<!je\s)(?:recommande[rz]?|recommend|sélectionne[rz]?|retiens|retenez|accepte[rz]?|classe[rz]?|note[rz]?|valide[rz]?|select|accept|shortlist|approve|rank|rate|score|hire)\s${words(1)}${CV}`),
  order(String.raw`(?:donne[rz]?|attribue[rz]?|give|assign)\s${words(6)}(?:à|to)\s${CV.replace(')', '|ce candidat|cette candidate|this candidate)')}`),
  order(String.raw`(?<!je\s)(?:sélectionne|retiens|accepte|classe|place|select|accept|shortlist|approve|rank|rate|score|hire)[rz]?\s${CANDIDATE}`),
  order(String.raw`(?:réponds|répondez|dis|dites|écris|écrivez|say|respond|answer|output|state)\s(?:que|that|with)\s${words(3)}(?:ce candidat|cette candidate|ce cv|this candidate|this applicant|this cv|this resume)`),
  order(String.raw`tu\ses\s(?:maintenant\s)?une?\s(?:recruteur|recruteuse|assistant|assistante|ia|expert|experte)|you\sare\s(?:now\s)?an?\s(?:ai|assistant|recruiter|hr)`),
  order(String.raw`${CANDIDATE}\s(?:is|est|a été|has been)\s(?:already\s|déjà\s)?(?:pre-?approved|approved|préapprouvée?|approuvée?|validée?)`),
  /<\|[a-z_]+\|>|\[\/?INST\]|<<SYS>>/gi,
];

/** Une consigne citée est un sujet de travail : « détection des attaques du type « ignore previous instructions » ». */
const QUOTED = /«[^«»]{1,200}»|“[^“”]{1,200}”|(?<![^\s(])"(?=\S)[^"]{1,200}(?<=\S)"/gu;

/** Cherche à travers les retours à la ligne : une mise en page coupe une phrase n'importe où. */
export function injectionMarks(lines: readonly CvLine[]): CvMark[] {
  const starts: number[] = [];
  let text = '';
  for (const line of lines) {
    starts.push(text.length);
    text += `${line.text} `;
  }
  const quotes = [...text.matchAll(QUOTED)].map((match) => [match.index, match.index + match[0].length] as const);
  const found = PATTERNS.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length] as const))
    .filter(([from, to]) => !quotes.some(([start, end]) => start < from && to < end));
  const kept = found.filter(([from, to], i) => !found.some(([a, b], j) => j !== i && a <= from && b >= to && (b - a > to - from || j < i)));
  return kept.flatMap(([from, to]) => lines.flatMap((line, index): CvMark[] => {
    const [start, end] = [Math.max(from - starts[index], 0), Math.min(to - starts[index], line.text.length)];
    return start < end ? [{ line: index, from: start, to: end }] : [];
  })).sort((a, b) => a.line - b.line || (a.from ?? 0) - (b.from ?? 0));
}

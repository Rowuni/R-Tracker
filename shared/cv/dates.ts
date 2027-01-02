const MONTH = [
  'janvier', 'février', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'aout', 'septembre', 'octobre', 'novembre', 'décembre', 'decembre',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'janv', 'févr', 'fevr', 'avr', 'juil', 'sept', 'oct', 'nov', 'déc', 'dec', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep',
].join('|');
const POINT = String.raw`(?:(?:(?:${MONTH})\.?|\d{1,2}[/.])\s*)?(?:19|20)\d{2}|(?:0?[1-9]|1[0-2])/\d{2}`;
const TO = String.raw`\s*(?:-|\u2013|\u2014|à|au|to|until|jusqu['’]en)\s*`;
const NOW = String.raw`aujourd['’]hui|présent|present|maintenant|now|today|en cours|ce jour`;
const RANGE = String.raw`(?:(?:depuis|since|from|de|d['’])\s*)?(?:(?:${MONTH})\.?${TO})?(?:${POINT})(?:${TO}(?:${POINT}|${NOW}))?`;
const DATES = new RegExp(String.raw`(?<![\p{L}\d/])(?:${RANGE})(?![\p{L}\d])`, 'giu');

export const hasDate = (text: string): boolean => text.search(DATES) !== -1;

const EDGES = /^[\s,;|:·•*▪◦()\u2013\u2014-]+|[\s,;|:·•(\u2013\u2014-]+$/g;

/** « Stage data, Acme, avril à août 2025 » devient « Stage data, Acme ». */
export function withoutDates(text: string): string {
  return text.replace(DATES, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(EDGES, '').trim();
}

const MONTH_RANK: readonly RegExp[] = [/^jan/, /^f[eé]/, /^mar/, /^a[vp]r/, /^ma[iy]/, /^ju(?:in|ne?)/, /^jui?l/, /^a[ou]/, /^sep/, /^oct/, /^nov/, /^d[eé]c/];
const ONE = String.raw`(?:(?:(\d{1,2})[/.])?(\d{1,2})[/.]|(${MONTH})\.?\s+)?((?:19|20)\d{2})`;
const PERIOD = new RegExp(String.raw`(?<![\p{L}\d/.])${ONE}\s*(?:-|\u2013|\u2014|à|au|to)\s*${ONE}(?![\p{L}\d])`, 'giu');
/** « 13/2024 », sauf la fin de « 12/05/2024 ». */
const BAD_MONTH = /(?<![\d/.])(?:1[3-9]|[2-9]\d|00)[/.](?:19|20)\d{2}(?!\d)/g;
/** « 05/28/2024 » : le mois d'abord. Une date ambiguë, « 05/06/2024 », se lit à la française, sauf si l'autre tranche. */
const isMonthFirst = (first: string | undefined, second: string | undefined): boolean => first !== undefined && Number(first) <= 12 && Number(second) > 12;
/** Un diplôme se prépare rarement plus de temps. */
const MAX_YEARS_AHEAD = 8;

/** Passages d'une ligne dont les dates se contredisent : fin avant le début, treizième mois, année trop lointaine. */
export function impossibleDates(text: string, year = new Date().getFullYear()): { from: number; to: number }[] {
  const rank = (number: string | undefined, name: string | undefined): number | null => {
    if (number !== undefined) return Number(number);
    return name === undefined ? null : MONTH_RANK.findIndex((month) => month.test(name.toLowerCase())) + 1;
  };
  const periods = [...text.matchAll(PERIOD)].filter(([, d1, m1, n1, y1, d2, m2, n2, y2]) => {
    const monthFirst = isMonthFirst(d1, m1) || isMonthFirst(d2, m2);
    const [start, end] = [rank(monthFirst ? d1 ?? m1 : m1, n1), rank(monthFirst ? d2 ?? m2 : m2, n2)];
    if (Number(y2) > year + MAX_YEARS_AHEAD) return true;
    return start !== null && end !== null ? Number(y2) * 12 + end < Number(y1) * 12 + start : Number(y2) < Number(y1);
  });
  return [...periods, ...text.matchAll(BAD_MONTH)].map((match) => ({ from: match.index, to: match.index + match[0].length }));
}

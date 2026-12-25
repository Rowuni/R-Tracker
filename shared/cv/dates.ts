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

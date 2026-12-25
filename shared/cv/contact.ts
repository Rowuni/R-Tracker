import { parseCv, type CvLine } from './parse';

const WORD = String.raw`[\p{L}\p{N}-]`;
const EMAIL = new RegExp(String.raw`(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@${WORD}{1,63}(?:\.${WORD}{1,63})+`, 'gu');
/** Indicatif puis numéro, « 06/00/00/00/00 », et format nord-américain. Ni une période « 01/2024 - 06/2025 », ni « +15 000 000 € ». */
const PHONES = [
  /(?<![\d/])\(?\+\d{1,3}\)?[\s.-]?(?:\(\d{1,3}\)[\s.-]?)?\d(?:[\s.-]?\d){6,11}(?!\d|\s?(?:[€$£]|euros?\b))/g,
  /(?<![\d/])0[\s.-]?\d(?:[\s.-]?\d){7,11}(?!\d)/g,
  /(?<![\d/])0\d(?:\/\d{2}){4}(?![\d/])/g,
  /(?<![\d.-])\(?\d{3}\)?[\s.-]\d{3}[.-]\d{4}(?![\d-])/g,
];
const TLD = 'com|fr|org|net|io|dev|me|eu|be|ch|ca|co|app|tech|info|pro|design|site|page';
const DOMAIN = String.raw`(?<![\p{L}\p{N}@._-])(?!(?:asp|vb|ado|ml)\.net\b)(?:[a-z0-9-]{1,63}\.){1,4}(?:${TLD})`;
const LINKS = [/(?:https?:\/\/|www\.)\S+/gi, new RegExp(String.raw`${DOMAIN}\/\S*`, 'giu')];
const NUMBER = String.raw`(?<!\d)\d{1,4}(?:\s?(?:bis|ter|[a-z]))?\s*,?\s+`;
const STREETS = [
  new RegExp(String.raw`${NUMBER}(?:rue|avenue|av\.|boulevard|impasse|all[ée]e|chemin|route|quai)\s[^,|·]{1,60}`, 'gi'),
  /\b\d{1,5}[A-Z]?\s+(?:\p{Lu}\p{L}+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Drive)\b\.?/gu,
];
const ANYWHERE = [EMAIL, ...PHONES, ...LINKS, ...STREETS];
/** En haut du CV seulement : ailleurs, « 12 cours de maths », « 3 BD Oracle » ou « Booking.com » décrivent une expérience. */
const ON_TOP = [
  new RegExp(String.raw`${DOMAIN}(?![\p{L}\p{N}])`, 'giu'),
  new RegExp(String.raw`${NUMBER}(?:bd|cours|place|cit[ée]|r[ée]sidence|square|lotissement|hameau|lieu-dit)\s[^,|·]{1,60}`, 'gi'),
];

const found = (patterns: readonly RegExp[], text: string): boolean => patterns.some((pattern) => text.search(pattern) !== -1);

/** Une colonne étroite coupe souvent une adresse e-mail en deux. */
function rejoinEmails(text: string): string {
  return text
    .replace(/(@[\p{L}\p{N}-]{0,63})\n((?:[\p{L}\p{N}-]{1,63})?(?:\.[\p{L}\p{N}-]{2,63})+)(?=\s|$)/gu, '$1$2')
    .replace(/(@[\p{L}\p{N}.-]{1,120}\.)\n([a-z]{2,10})(?=\s|$)/gu, '$1$2')
    .replace(/(?<=[\p{L}\p{N}._+-])\n(@[\p{L}\p{N}-]{1,63}\.)/gu, '$1');
}

export const hasEmail = (text: string): boolean => found([EMAIL], rejoinEmails(text));
export const hasPhone = (text: string): boolean => found(PHONES, text);

type Placed = Pick<CvLine, 'text' | 'section'>;
const patternsFor = ({ section }: Placed): readonly RegExp[] =>
  section === null || section === 'contact' || section === 'profile' ? [...ANYWHERE, ...ON_TOP] : ANYWHERE;

/** E-mail, téléphone, lien ou adresse : ni un métier, ni une ville seule. */
export const isContact = (line: Placed): boolean => found(patternsFor(line), line.text);

export function stripContact(line: Placed): string {
  if (!isContact(line)) return line.text;
  const kept = patternsFor(line).reduce((rest, pattern) => rest.replace(pattern, ' '), line.text);
  return /\p{L}{2}/u.test(kept) ? kept.replace(/\s+/g, ' ').replace(/^[\s,;|·•:-]+|[\s,;|·•:-]+$/g, '') : '';
}

/** Retire les coordonnées reconnues : une IA n'en a pas besoin pour relire un CV. */
export function withoutContact(text: string): string {
  return parseCv({ text: rejoinEmails(text) }).map(stripContact).filter((line) => line !== '').join('\n');
}

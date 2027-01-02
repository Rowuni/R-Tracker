import { parseCv, type CvLine } from './parse';

const WORD = String.raw`[\p{L}\p{N}-]`;
const EMAIL = new RegExp(String.raw`(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@${WORD}{1,63}(?:\.${WORD}{1,63})+`, 'gu');
/** Une espace, un point ou un tiret, jamais un retour à la ligne : deux dates l'une sous l'autre ne font pas un numéro. */
const DASH = String.raw`\u2010-\u2015-`;
const SEP = String.raw`(?:[^\S\n]|[.${DASH}])`;
/** « 09.2023 », « 01.09.2024 » ou « 01.09.24-31.08.26 » : le début d'une période, pas d'un numéro. */
const NOT_DATE = String.raw`(?!0\d${SEP}(?:\d{2}${SEP})?(?:19|20)\d{2}(?!\d)|\d{2}\.\d{2}\.\d{2}[${DASH}]\d{2}\.)`;
/**
 * Indicatif puis numéro, « 06 00 00 00 00 », « 06/00/00/00/00 », « 0470/12.34.56 » en Belgique, et format nord-américain.
 * Ni une période « 01/2024 - 06/2025 », ni « +15 000 000 € ».
 */
const PHONES = [
  new RegExp(String.raw`(?<![\d/])\(?\+\d{1,3}\)?${SEP}?(?:\(\d{1,3}\)${SEP}?)?\d(?:(?:${SEP}|/)?\d){6,11}(?!\d|\s?(?:[€$£]|euros?\b))`, 'g'),
  new RegExp(String.raw`(?<![\d/]|\d[.-])${NOT_DATE}0${SEP}?\d(?:${SEP}?\d){7,11}(?!\d)`, 'g'),
  new RegExp(String.raw`(?<![\d/])0\d(?:[^\S\n]?[/.${DASH}][^\S\n]?\d{2}){4}(?![\d/])`, 'g'),
  // « 33 6 00 00 00 00 » : l'indicatif sans son « + ».
  new RegExp(String.raw`(?<![\d/.,])3[23]${SEP}?[1-9]\d{0,2}(?:${SEP}?\d{2}){3,4}(?!\d|\s?(?:[€$£]|euros?\b))`, 'g'),
  new RegExp(String.raw`(?<![\d/])0\d{1,3}/(?!(?:19|20)\d{2}(?!\d))\d{2,3}(?:${SEP}?\d{2,3}){2,3}(?![\d/])`, 'g'),
  new RegExp(String.raw`(?<![\d.-])\(?\d{3}\)?${SEP}\d{3}[.-]\d{4}(?![\d-])`, 'g'),
];
const TLD = 'com|fr|org|net|io|dev|me|eu|be|ch|ca|co|app|tech|info|pro|design|site|page';
const DOMAIN = String.raw`(?<![\p{L}\p{N}@._-])(?!(?:asp|vb|ado|ml)\.net\b)(?:[a-z0-9-]{1,63}\.){1,4}(?:${TLD})`;
const LINKS = [/(?:https?:\/\/|www\.)\S+/gi, new RegExp(String.raw`${DOMAIN}\/\S*`, 'giu')];
const NUMBER = String.raw`(?<!\d)\d{1,4}(?:\s?(?:bis|ter|[a-z]))?\s*,?\s+`;
/** Jusqu'à une virgule, ou au code postal qui suit : la ville, elle, sert au profil. */
const STREET_NAME = String.raw`(?:(?!\s(?:-\s)?(?:B-)?\d{4,5}\s+\p{L})[^,|·]){1,60}`;
/** « Rue des Essais 12 bte 3 » : en Belgique, le numéro suit la rue. */
const NUMBER_AFTER = String.raw`\s*,?\s+(?!(?:19|20)\d{2}(?!\d))\d{1,4}\s?[a-z]?(?![\p{L}\d])(?:\s?(?:bte|bo[iî]te|bus)\s?\w{1,4})?`;
const STREETS = [
  new RegExp(String.raw`${NUMBER}(?:rue|avenue|av\.|boulevard|impasse|all[ée]e|chemin|route|quai)\s${STREET_NAME}`, 'giu'),
  /\b\d{1,5}[A-Z]?\s+(?:\p{Lu}\p{L}+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Drive)\b\.?/gu,
];
/** Numéro de sécurité sociale : sexe, année, mois, département, commune, ordre, clé. */
export const SOCIAL_SECURITY = /(?<!\d)[12]\s?\d{2}\s?(?:0[1-9]|1[0-2])\s?(?:\d{2}|2[AB])\s?\d{3}\s?\d{3}(?:\s?\d{2})?(?!\d)/g;
const ANYWHERE = [EMAIL, SOCIAL_SECURITY, ...PHONES, ...LINKS, ...STREETS];
/** En haut du CV seulement : ailleurs, « 12 cours de maths », « 3 BD Oracle » ou « Booking.com » décrivent une expérience. */
const ON_TOP = [
  // « camille @ example.org », « camille(at)example.org », et un compte « @camille ».
  new RegExp(String.raw`[\p{L}\p{N}._%+-]{1,64}\s?(?:@|[(\[]\s?(?:at|arobase)\s?[)\]])\s?${WORD}{1,63}(?:\.${WORD}{1,63})+`, 'giu'),
  /(?<![\p{L}\p{N}.])@[\p{L}\p{N}_.]{3,}/gu,
  new RegExp(String.raw`${DOMAIN}(?![\p{L}\p{N}])`, 'giu'),
  new RegExp(String.raw`${NUMBER}(?:bd|cours|place|cit[ée]|r[ée]sidence|square|lotissement|hameau|lieu-dit)\s${STREET_NAME}`, 'giu'),
  new RegExp(String.raw`(?<!\p{L})(?:rue|avenue|av\.|boulevard|bd|chauss[ée]e|place|square|quai|chemin|route|clos|dr[èe]ve|impasse|all[ée]e)\s[^,|·\d]{1,60}?${NUMBER_AFTER}`, 'giu'),
  new RegExp(String.raw`(?<!\p{L})[\p{L}-]{2,40}(?:straat|laan|steenweg|plein|dreef)${NUMBER_AFTER}`, 'giu'),
];

const found = (patterns: readonly RegExp[], text: string): boolean => patterns.some((pattern) => text.search(pattern) !== -1);

/** Une colonne étroite coupe souvent une adresse e-mail en deux. */
function rejoinEmails(text: string): string {
  return text
    .replace(/(@[\p{L}\p{N}-]{0,63})\n((?:[\p{L}\p{N}-]{1,63})?(?:\.[\p{L}\p{N}-]{2,63})+)(?=\s|$)/gu, '$1$2')
    .replace(/(@[\p{L}\p{N}.-]{1,120}\.)\n([a-z]{2,10})(?=\s|$)/gu, '$1$2')
    .replace(/(?<=[\p{L}\p{N}._+-])\n(@[\p{L}\p{N}-]{1,63}\.)/gu, '$1');
}

const CUT_PHONE = new RegExp(String.raw`(?<![\d/.-])((?:\+\d{2,3}${SEP}?\d{1,3}|0\d{1,2})(?:${SEP}?\d{2}){0,3})${SEP}?\n(\d{2}(?:${SEP}?\d{2}){0,3})(?=[^\S\n]*(?:[|·,]|\n|$))`, 'g');
const digits = (text: string): number => text.replace(/\D/g, '').length;

/** Une colonne étroite coupe aussi un numéro en deux : « 06 39 98 », puis « 01 23 ». */
const rejoinPhones = (text: string): string =>
  text.replace(CUT_PHONE, (whole, start: string, end: string) => {
    const total = digits(start) + digits(end);
    return start.startsWith('+') ? (total >= 10 && total <= 13 ? `${start} ${end}` : whole) : total === 10 ? `${start} ${end}` : whole;
  });

export const hasEmail = (text: string): boolean => found([EMAIL], rejoinEmails(text));
export const hasPhone = (text: string): boolean => found(PHONES, rejoinPhones(text));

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

const CUT_LINK = new RegExp(String.raw`((?:https?://|www\.|${DOMAIN}/)\S*)\n(\S+)(?=\s|$)`, 'giu');

/** Un lien se coupe après un tiret ou une barre, ou au milieu d'un identifiant qui contient des chiffres. */
const rejoinLinks = (text: string): string =>
  text.replace(CUT_LINK, (whole, start: string, end: string) => (/[-/_.=]$/.test(start) || /^[a-z]*\d[\w/-]*$/i.test(end) ? start + end : whole));

/** Retire les coordonnées reconnues : une IA n'en a pas besoin pour relire un CV. */
export function withoutContact(text: string): string {
  return parseCv({ text: rejoinPhones(rejoinLinks(rejoinEmails(text))) }).map(stripContact).filter((line) => line !== '').join('\n');
}

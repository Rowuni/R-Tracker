/**
 * Utilitaires de dates sans fuseau horaire.
 * Les dates "jour" sont des chaînes AAAA-MM-JJ, les dates-heures AAAA-MM-JJTHH:mm (heure locale).
 */

const DAY_MS = 86_400_000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Heure lisible : « 14:30 » en français, « 2:30 pm » en anglais, où le format 12 heures domine. */
export function formatClock(hours: number, minutes: number, lang: 'fr' | 'en'): string {
  if (lang === 'fr') return `${pad(hours)}:${pad(minutes)}`;
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'am' : 'pm'}`;
}

/** Heure d'une date « AAAA-MM-JJTHH:MM », dans le format de la langue. */
export function clockOf(date: string, lang: 'fr' | 'en'): string {
  const [hours, minutes] = date.slice(11, 16).split(':').map(Number);
  return formatClock(hours ?? 0, minutes ?? 0, lang);
}

export function toLocalISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toLocalISODateTime(date: Date): string {
  return `${toLocalISODate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Jour local (AAAA-MM-JJ) d'un horodatage ISO UTC (createdAt / updatedAt). */
export function timestampToLocalDate(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? timestamp.slice(0, 10) : toLocalISODate(date);
}

export function todayISO(): string {
  return toLocalISODate(new Date());
}

/** Vérifie qu'une chaîne AAAA-MM-JJ correspond à une date réelle du calendrier. */
export function isValidISODate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Jour AAAA-MM-JJ à partir de l'année (deux chiffres : 20xx), du mois (1 à 12) et du jour ; null s'il n'existe pas. */
export function isoDate(year: number, month: number, day: number): string | null {
  const value = `${year < 100 ? 2000 + year : year}-${pad(month)}-${pad(day)}`;
  return isValidISODate(value) ? value : null;
}

/**
 * Format de saisie des dates : année, jour ou mois en premier. Par défaut le format informatique (AAAA/MM/JJ),
 * le seul sans ambiguïté entre jour et mois.
 */
export const DATE_FORMATS = ['ymd', 'dmy', 'mdy'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const DEFAULT_DATE_FORMAT: DateFormat = 'ymd';

export function isDateFormat(value: unknown): value is DateFormat {
  return typeof value === 'string' && (DATE_FORMATS as readonly string[]).includes(value);
}

// Les zéros sont facultatifs ; « - » et « . » valent « / », et « T » vaut l'espace avant l'heure.
const YEAR_FIRST_RE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?$/;
const YEAR_LAST_RE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?: +(\d{1,2}):(\d{2}))?$/;

/** Valeur stockée (AAAA-MM-JJ ou AAAA-MM-JJTHH:mm) telle qu'affichée dans un champ de date. */
export function formatDateInput(value: string, format: DateFormat = DEFAULT_DATE_FORMAT): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(value);
  if (!match) return value;
  const [, y, m, d, time] = match;
  const day = format === 'ymd' ? `${y}/${m}/${d}` : format === 'dmy' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
  return time ? `${day} ${time}` : day;
}

/** Année, mois, jour, heures et minutes lus dans le texte ; une date qui commence par l'année se lit dans tous les formats. */
function dateParts(text: string, format: DateFormat): (string | undefined)[] | null {
  const yearFirst = YEAR_FIRST_RE.exec(text);
  if (yearFirst) return yearFirst.slice(1);
  const yearLast = format === 'ymd' ? null : YEAR_LAST_RE.exec(text);
  if (!yearLast) return null;
  const [, a, b, y, hours, minutes] = yearLast;
  return format === 'dmy' ? [y, b, a, hours, minutes] : [y, a, b, hours, minutes];
}

/** Texte d'un champ de date en valeur stockée ; '' s'il est vide, null s'il n'est pas une date (ou date-heure) réelle. */
export function parseDateInput(text: string, withTime: boolean, format: DateFormat = DEFAULT_DATE_FORMAT): string | null {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  const parts = dateParts(trimmed, format);
  if (!parts) return null;
  const [y, m, d, hours, minutes] = parts;
  const day = isoDate(Number(y), Number(m), Number(d));
  if (!day || (hours === undefined) === withTime) return null;
  if (!withTime) return day;
  return Number(hours) < 24 && Number(minutes) < 60 ? `${day}T${pad(Number(hours))}:${minutes}` : null;
}

function toUTCDay(value: string): number {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Nombre de jours entre deux dates (b - a). Accepte AAAA-MM-JJ ou AAAA-MM-JJTHH:mm. */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUTCDay(b) - toUTCDay(a)) / DAY_MS);
}

export function addDays(date: string, days: number): string {
  const d = new Date(toUTCDay(date) + days * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Lundi de la semaine contenant la date. */
export function startOfWeek(date: string): string {
  const day = new Date(toUTCDay(date)).getUTCDay(); // 0 = dimanche
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}

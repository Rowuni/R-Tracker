/** Dates sans fuseau : AAAA-MM-JJ ou AAAA-MM-JJTHH:mm, heure locale. */

const DAY_MS = 86_400_000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatClock(hours: number, minutes: number, lang: 'fr' | 'en'): string {
  if (lang === 'fr') return `${pad(hours)}:${pad(minutes)}`;
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'am' : 'pm'}`;
}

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

export function timestampToLocalDate(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? timestamp.slice(0, 10) : toLocalISODate(date);
}

export function todayISO(): string {
  return toLocalISODate(new Date());
}

export function isValidISODate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isoDate(year: number, month: number, day: number): string | null {
  const value = `${year < 100 ? 2000 + year : year}-${pad(month)}-${pad(day)}`;
  return isValidISODate(value) ? value : null;
}

/** AAAA/MM/JJ par défaut : aucune ambiguïté entre jour et mois. */
export const DATE_FORMATS = ['ymd', 'dmy', 'mdy'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const DEFAULT_DATE_FORMAT: DateFormat = 'ymd';

export function isDateFormat(value: unknown): value is DateFormat {
  return typeof value === 'string' && (DATE_FORMATS as readonly string[]).includes(value);
}

// Zéros facultatifs ; « - » et « . » valent « / ».
const YEAR_FIRST_RE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?$/;
const YEAR_LAST_RE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?: +(\d{1,2}):(\d{2}))?$/;

export function formatDateInput(value: string, format: DateFormat = DEFAULT_DATE_FORMAT): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(value);
  if (!match) return value;
  const [, y, m, d, time] = match;
  const day = format === 'ymd' ? `${y}/${m}/${d}` : format === 'dmy' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
  return time ? `${day} ${time}` : day;
}

function dateParts(text: string, format: DateFormat): (string | undefined)[] | null {
  const yearFirst = YEAR_FIRST_RE.exec(text);
  if (yearFirst) return yearFirst.slice(1);
  const yearLast = format === 'ymd' ? null : YEAR_LAST_RE.exec(text);
  if (!yearLast) return null;
  const [, a, b, y, hours, minutes] = yearLast;
  return format === 'dmy' ? [y, b, a, hours, minutes] : [y, a, b, hours, minutes];
}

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

export function daysBetween(a: string, b: string): number {
  return Math.round((toUTCDay(b) - toUTCDay(a)) / DAY_MS);
}

export function addDays(date: string, days: number): string {
  const d = new Date(toUTCDay(date) + days * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Les derniers jours, du plus ancien à `today` compris. */
export function lastDays(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i + 1 - count));
}

export function startOfWeek(date: string): string {
  const day = new Date(toUTCDay(date)).getUTCDay(); // 0 = dimanche
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}

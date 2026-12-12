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

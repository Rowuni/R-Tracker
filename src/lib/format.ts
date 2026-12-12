import { clockOf, daysBetween, formatClock, todayISO } from '@shared/dates';
import { LANG, LOCALE, plural, t } from '@/lib/i18n';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: LANG === 'en' ? 'numeric' : '2-digit', minute: '2-digit', hour12: LANG === 'en' });

function toDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const [hh, mm] = value.length > 10 ? value.slice(11, 16).split(':').map(Number) : [0, 0];
  return new Date(y, m - 1, d, hh, mm);
}

/** 12 nov. 2026 (l'année est omise si c'est l'année courante). */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = toDate(value);
  return date.getFullYear() === new Date().getFullYear()
    ? shortDateFormatter.format(date)
    : dateFormatter.format(date);
}

export function formatLongDate(value: string): string {
  const text = weekdayFormatter.format(toDate(value));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** « 14:30 » en français, « 2:30 pm » en anglais. */
export function formatTime(value: string): string | null {
  return value.length > 10 ? clockOf(value, LANG) : null;
}

/** Heure pleine d'une liste de choix : « 9 h » en français, « 9:00 am » en anglais. */
export function formatHour(hour: number): string {
  return LANG === 'fr' ? t('{0} h', hour) : formatClock(hour, 0, LANG);
}

/** "aujourd'hui", "hier", "il y a 5 j", "dans 3 j". */
export function formatRelative(value: string | null | undefined, today = todayISO()): string {
  if (!value) return '—';
  const diff = daysBetween(today, value);
  if (diff === 0) return t('aujourd’hui');
  if (diff === -1) return t('hier');
  if (diff === 1) return t('demain');
  if (diff < 0) {
    const days = -diff;
    if (days < 30) return t('il y a {0} j', days);
    const months = Math.round(days / 30);
    return months < 12 ? t('il y a {0} mois', months) : t('il y a {0} an(s)', Math.round(days / 365));
  }
  return diff < 30 ? t('dans {0} j', diff) : t('dans {0} mois', Math.round(diff / 30));
}

/** Échéance d'un rappel : "en retard de 3 j", "aujourd'hui", "dans 2 j". */
export function formatDue(reminder: { dueDate: string; overdueDays: number }): string {
  if (reminder.overdueDays > 0) return t('en retard de {0} j', reminder.overdueDays);
  if (reminder.overdueDays === 0) return t('aujourd’hui');
  return formatRelative(reminder.dueDate);
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : t('{0} %', Math.round(value * 100));
}

/** « 3 candidatures » : accord en nombre, dans la langue de l'interface. */
export { plural as pluralize };

/** Heures pleines d'une journée, pour les listes de choix d'heure. */
export const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** Nombre décimal à la mode locale (virgule en français, point en anglais). */
export function formatNumber(value: number, digits = 1): string {
  return value.toLocaleString(LOCALE, { maximumFractionDigits: digits });
}

/** Instant précis (horodatage ISO) : « mer. 9 déc., 14:30 ». */
export function formatDateTime(timestamp: string): string {
  return dateTimeFormatter.format(new Date(timestamp));
}

/** Taille de fichier lisible. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return t('{0} o', bytes);
  if (bytes < 1024 * 1024) return t('{0} Ko', formatNumber(bytes / 1024, 0));
  return t('{0} Mo', formatNumber(bytes / (1024 * 1024)));
}

export { hostname } from '@shared/text';

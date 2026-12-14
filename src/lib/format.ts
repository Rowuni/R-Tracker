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

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = toDate(value);
  return date.getFullYear() === new Date().getFullYear()
    ? shortDateFormatter.format(date)
    : dateFormatter.format(date);
}

export function formatLongDate(value: string): string {
  const text = weekdayFormatter.format(toDate(value));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatTime(value: string): string | null {
  return value.length > 10 ? clockOf(value, LANG) : null;
}

export function formatHour(hour: number): string {
  return LANG === 'fr' ? t('{0} h', hour) : formatClock(hour, 0, LANG);
}

export function formatRelative(value: string | null | undefined, today = todayISO()): string {
  if (!value) return '-';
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

export function formatDue(reminder: { dueDate: string; overdueDays: number }): string {
  if (reminder.overdueDays > 0) return t('en retard de {0} j', reminder.overdueDays);
  if (reminder.overdueDays === 0) return t('aujourd’hui');
  return formatRelative(reminder.dueDate);
}

export function formatPercent(value: number | null): string {
  return value === null ? '-' : t('{0} %', Math.round(value * 100));
}

export { plural as pluralize };

export const HOURS = Array.from({ length: 24 }, (_, h) => h);

export function formatNumber(value: number, digits = 1): string {
  return value.toLocaleString(LOCALE, { maximumFractionDigits: digits });
}

export function formatDateTime(timestamp: string): string {
  return dateTimeFormatter.format(new Date(timestamp));
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return t('{0} o', bytes);
  if (bytes < 1024 * 1024) return t('{0} Ko', formatNumber(bytes / 1024, 0));
  return t('{0} Mo', formatNumber(bytes / (1024 * 1024)));
}

export { hostname } from '@shared/text';

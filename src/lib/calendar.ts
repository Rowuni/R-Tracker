import { addDays } from '@shared/dates';
import type { ApplicationEvent } from '@shared/schema';
import { downloadBlob } from './download';
import { eventTitle } from './labels';
import { t } from '@/lib/i18n';

/**
 * Export iCalendar (.ics) des entretiens et appels, lisible par Google Agenda, Outlook, Apple Calendrier…
 * Les heures sont « flottantes » (sans fuseau) : l'agenda les place à l'heure locale, comme dans l'application.
 */

export interface CalendarEntry {
  event: ApplicationEvent;
  company: string;
  position?: string;
  url?: string;
  contact?: string;
}

/** Types d'événements qui ont leur place dans un agenda. */
export const CALENDAR_TYPES = new Set<ApplicationEvent['type']>(['interview', 'call']);

/** Durée par défaut d'un entretien dont on ne connaît que l'heure de début. */
const DURATION_MINUTES = 60;

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n');
}

/** Coupe les lignes de plus de 75 octets, comme l'exige la norme (RFC 5545, 3.1). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74; // les lignes suivantes commencent par une espace
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const compact = (value: string) => value.replace(/[-:]/g, '');

function utcStamp(date: Date): string {
  return `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

function timing(date: string): string[] {
  if (date.length === 10) {
    return [`DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`];
  }
  const [day, time] = date.split('T');
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + DURATION_MINUTES;
  const endDay = total >= 24 * 60 ? addDays(day, 1) : day;
  const end = `${String(Math.floor(total / 60) % 24).padStart(2, '0')}${String(total % 60).padStart(2, '0')}00`;
  return [`DTSTART:${compact(day)}T${compact(time)}00`, `DTEND:${compact(endDay)}T${end}`];
}

function vevent({ event, company, position, url, contact }: CalendarEntry, now: Date): string[] {
  const details = [
    position && t('Poste : {0}', position),
    contact && t('Contact : {0}', contact),
    event.description,
    url && t('Annonce : {0}', url),
  ].filter(Boolean).join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:${escapeText(event.id)}@r-tracker`,
    `DTSTAMP:${utcStamp(now)}`,
    ...timing(event.date),
    `SUMMARY:${escapeText(`${eventTitle(event.title)} · ${company}`)}`,
    ...(details ? [`DESCRIPTION:${escapeText(details)}`] : []),
    ...(url ? [`URL:${url}`] : []),
    'END:VEVENT',
  ];
}

export function buildCalendar(entries: readonly CalendarEntry[], now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//R-Tracker//Entretiens//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...entries.flatMap((entry) => vevent(entry, now)),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Télécharge un fichier .ics : un double-clic l'ajoute à l'agenda par défaut (Outlook, Calendrier…), Google Agenda l'importe. */
export function downloadCalendar(entries: readonly CalendarEntry[], filename: string): void {
  const safe = filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  downloadBlob(new Blob([buildCalendar(entries)], { type: 'text/calendar;charset=utf-8' }), `${safe || 'agenda'}.ics`);
}

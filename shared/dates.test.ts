import { describe, expect, it } from 'vitest';
import {
  addDays,
  clockOf,
  formatClock,
  formatDateInput,
  daysBetween,
  isValidISODate,
  lastDays,
  parseDateInput,
  startOfWeek,
  toLocalISODate,
  toLocalISODateTime,
} from './dates';

describe('dates', () => {
  it('formate une date locale en AAAA-MM-JJ et AAAA-MM-JJTHH:mm', () => {
    const d = new Date(2026, 0, 5, 9, 7);
    expect(toLocalISODate(d)).toBe('2026-01-05');
    expect(toLocalISODateTime(d)).toBe('2026-01-05T09:07');
  });

  it('valide les dates du calendrier', () => {
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('26-02-01')).toBe(false);
  });

  it('calcule les écarts en jours, y compris avec une heure', () => {
    expect(daysBetween('2026-03-01', '2026-03-11')).toBe(10);
    expect(daysBetween('2026-03-11T18:00', '2026-03-01')).toBe(-10);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // changement d'heure
  });

  it('ajoute des jours en franchissant les mois et années', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('retourne le lundi de la semaine', () => {
    expect(startOfWeek('2026-11-12')).toBe('2026-11-09'); // jeudi
    expect(startOfWeek('2026-11-09')).toBe('2026-11-09'); // lundi
    expect(startOfWeek('2026-11-15')).toBe('2026-11-09'); // dimanche
  });
});

describe('formatClock', () => {
  it('écrit l’heure sur 24 heures en français et sur 12 heures en anglais', () => {
    expect(formatClock(14, 5, 'fr')).toBe('14:05');
    expect(formatClock(9, 0, 'fr')).toBe('09:00');
    expect(formatClock(14, 5, 'en')).toBe('2:05 pm');
    expect(formatClock(0, 30, 'en')).toBe('12:30 am');
    expect(formatClock(12, 0, 'en')).toBe('12:00 pm');
    expect(clockOf('2026-12-10T08:15', 'en')).toBe('8:15 am');
  });
});

describe('champ de date AAAA/MM/JJ', () => {
  it('affiche un jour ou une date-heure au format informatique', () => {
    expect(formatDateInput('2026-03-07')).toBe('2026/03/07');
    expect(formatDateInput('2026-03-07T09:05')).toBe('2026/03/07 09:05');
    expect(formatDateInput('')).toBe('');
  });

  it('lit un jour, avec ou sans zéros, et quelques séparateurs', () => {
    expect(parseDateInput('2026/03/07', false)).toBe('2026-03-07');
    expect(parseDateInput(' 2026/3/7 ', false)).toBe('2026-03-07');
    expect(parseDateInput('2026-03-07', false)).toBe('2026-03-07');
    expect(parseDateInput('2026.03.07', false)).toBe('2026-03-07');
  });

  it('rend une chaîne vide pour un champ vide', () => {
    expect(parseDateInput('   ', false)).toBe('');
    expect(parseDateInput('', true)).toBe('');
  });

  it('refuse les dates ambiguës, incomplètes ou qui n’existent pas', () => {
    expect(parseDateInput('07/03/2026', false)).toBeNull();
    expect(parseDateInput('03/07/2026', false)).toBeNull();
    expect(parseDateInput('2026/03', false)).toBeNull();
    expect(parseDateInput('2026/02/30', false)).toBeNull();
    expect(parseDateInput('2026/13/01', false)).toBeNull();
    expect(parseDateInput('2026/03/07 09:00', false)).toBeNull();
  });

  it('lit une date-heure sur 24 heures', () => {
    expect(parseDateInput('2026/03/07 09:05', true)).toBe('2026-03-07T09:05');
    expect(parseDateInput('2026/3/7 9:05', true)).toBe('2026-03-07T09:05');
    expect(parseDateInput('2026-03-07T23:59', true)).toBe('2026-03-07T23:59');
  });

  it('exige une heure valide pour une date-heure', () => {
    expect(parseDateInput('2026/03/07', true)).toBeNull();
    expect(parseDateInput('2026/03/07 24:00', true)).toBeNull();
    expect(parseDateInput('2026/03/07 12:60', true)).toBeNull();
  });
});

describe('champ de date au format choisi', () => {
  it('affiche le jour ou le mois en premier', () => {
    expect(formatDateInput('2026-03-07', 'dmy')).toBe('07/03/2026');
    expect(formatDateInput('2026-03-07T09:05', 'dmy')).toBe('07/03/2026 09:05');
    expect(formatDateInput('2026-03-07', 'mdy')).toBe('03/07/2026');
    expect(formatDateInput('2026-03-07', 'ymd')).toBe('2026/03/07');
  });

  it('lit la date dans le format choisi', () => {
    expect(parseDateInput('07/03/2026', false, 'dmy')).toBe('2026-03-07');
    expect(parseDateInput('7.3.2026', false, 'dmy')).toBe('2026-03-07');
    expect(parseDateInput('03/07/2026', false, 'mdy')).toBe('2026-03-07');
    expect(parseDateInput('07/03/2026 09:05', true, 'dmy')).toBe('2026-03-07T09:05');
    expect(parseDateInput('03/07/2026 9:05', true, 'mdy')).toBe('2026-03-07T09:05');
  });

  it('accepte toujours une date qui commence par l’année', () => {
    expect(parseDateInput('2026/03/07', false, 'dmy')).toBe('2026-03-07');
    expect(parseDateInput('2026-03-07T09:05', true, 'mdy')).toBe('2026-03-07T09:05');
  });

  it('refuse un jour ou un mois qui n’existe pas dans ce format', () => {
    expect(parseDateInput('13/01/2026', false, 'mdy')).toBeNull();
    expect(parseDateInput('31/02/2026', false, 'dmy')).toBeNull();
    expect(parseDateInput('07/03/26', false, 'dmy')).toBeNull();
  });
});

describe('lastDays', () => {
  it('va du plus ancien à aujourd’hui, en passant le mois et l’année', () => {
    expect(lastDays('2027-01-02', 4)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(lastDays('2028-03-01', 2)).toEqual(['2028-02-29', '2028-03-01']);
  });

  it('ne saute ni ne répète de jour aux changements d’heure', () => {
    const days = lastDays('2026-11-10', 28);
    expect(days[0]).toBe('2026-10-14');
    expect(new Set(days).size).toBe(28);
  });
});

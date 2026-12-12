import { describe, expect, it } from 'vitest';
import {
  addDays,
  clockOf,
  formatClock,
  daysBetween,
  isValidISODate,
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

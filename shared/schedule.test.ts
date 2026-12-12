import { describe, expect, it } from 'vitest';
import { EMPTY_SCHEDULE_STATE, isScheduleDue, nextSlot, previousSlot, type ScheduleConfig } from './schedule';

// Mercredi 9 décembre 2026, 10 h 30.
const NOW = new Date(2026, 11, 9, 10, 30);
const MONDAY_9 = { enabled: true, days: [1], hour: 9 } satisfies ScheduleConfig;

describe('créneaux de la recherche programmée', () => {
  it('trouve le créneau passé et le prochain', () => {
    expect(previousSlot(MONDAY_9, NOW)).toEqual(new Date(2026, 11, 7, 9));
    expect(nextSlot(MONDAY_9, NOW)).toEqual(new Date(2026, 11, 14, 9));
  });

  it('compte le créneau du jour une fois l’heure passée', () => {
    const daily = { enabled: true, days: [0, 1, 2, 3, 4, 5, 6], hour: 10 };
    expect(previousSlot(daily, NOW)).toEqual(new Date(2026, 11, 9, 10));
    expect(nextSlot(daily, NOW)).toEqual(new Date(2026, 11, 10, 10));
    expect(nextSlot({ ...daily, hour: 11 }, NOW)).toEqual(new Date(2026, 11, 9, 11));
  });

  it('n’a aucun créneau si le programme est coupé ou sans jour', () => {
    expect(previousSlot({ ...MONDAY_9, enabled: false }, NOW)).toBeNull();
    expect(nextSlot({ ...MONDAY_9, days: [] }, NOW)).toBeNull();
  });
});

describe('recherche due', () => {
  it('lance le créneau manqué une seule fois', () => {
    expect(isScheduleDue(MONDAY_9, EMPTY_SCHEDULE_STATE, NOW)).toBe(true);
    const ran = { ...EMPTY_SCHEDULE_STATE, lastRunAt: new Date(2026, 11, 9, 10, 0).toISOString() };
    expect(isScheduleDue(MONDAY_9, ran, NOW)).toBe(false);
    expect(isScheduleDue(MONDAY_9, ran, new Date(2026, 11, 14, 9, 1))).toBe(true);
  });

  it('ignore les créneaux antérieurs au réglage', () => {
    const since = { ...EMPTY_SCHEDULE_STATE, since: new Date(2026, 11, 8, 12).toISOString() };
    expect(isScheduleDue(MONDAY_9, since, NOW)).toBe(false);
  });

  it('ne fait rien si le programme est coupé', () => {
    expect(isScheduleDue({ ...MONDAY_9, enabled: false }, EMPTY_SCHEDULE_STATE, NOW)).toBe(false);
  });
});

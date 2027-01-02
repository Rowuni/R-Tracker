import { describe, expect, it } from 'vitest';
import { currentSeason, seasonOn } from './season';

describe('saison du jour', () => {
  it.each([
    ['2026-12-01', 'winter'], ['2027-02-28', 'winter'], ['2027-03-01', 'spring'], ['2027-05-31', 'spring'],
    ['2027-06-01', 'summer'], ['2027-08-31', 'summer'], ['2027-09-01', 'autumn'], ['2026-11-30', 'autumn'],
  ] as const)('le %s : %s', (day, season) => {
    expect(seasonOn(day)).toBe(season);
  });

  it('reste celle du calendrier, sauf si le joueur en a choisi une', () => {
    expect(currentSeason('2026-12-31', 'spring')).toBe('spring');
    expect(currentSeason('2026-12-31', 'date')).toBe('winter');
  });

  it('se rabat sur l’été si la date est illisible', () => {
    expect(seasonOn('inconnu')).toBe('summer');
  });
});

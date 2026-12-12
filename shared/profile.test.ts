import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, isProfileReady, updateProfile } from './profile';

describe('updateProfile', () => {
  it('donne un poids au critère ignoré que l’on vient de remplir', () => {
    const next = updateProfile(DEFAULT_PROFILE, { sectors: ['Énergie'] });
    expect(next.weights.sectors).toBe(1);
    expect(next.weights.companyTypes).toBe(0);
    expect(DEFAULT_PROFILE.weights.sectors).toBe(0);
  });

  it('respecte un « Peu importe » choisi ensuite', () => {
    const filled = updateProfile(DEFAULT_PROFILE, { sectors: ['Énergie'] });
    const ignored = updateProfile(filled, { weights: { ...filled.weights, sectors: 0 } });
    expect(ignored.weights.sectors).toBe(0);
    expect(updateProfile(ignored, { sectors: ['Énergie', 'Santé'] }).weights.sectors).toBe(0);
  });

  it('ne touche pas aux poids déjà réglés', () => {
    expect(updateProfile(DEFAULT_PROFILE, { roles: ['Data'] }).weights).toEqual(DEFAULT_PROFILE.weights);
  });
});

describe('isProfileReady', () => {
  it('demande au moins un métier ou un sujet', () => {
    expect(isProfileReady(DEFAULT_PROFILE)).toBe(false);
    expect(isProfileReady({ ...DEFAULT_PROFILE, topics: ['SQL'] })).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, MANDATORY, isProfileReady, localizeLegacyNotes, searchProfileSchema, updateProfile, upgradeProfile } from './profile';

/** Profil tel que l'enregistrait la 3.0.0. */
function legacyProfile(changes: Record<string, unknown> = {}): Record<string, unknown> {
  const { contracts: _contracts, city: _city, transports: _transports, maxTravelMinutes: _max, weights, ...rest } = DEFAULT_PROFILE;
  const { city: _cityWeight, ...otherWeights } = weights;
  return {
    ...rest, contract: 'permanent', locations: [], topics: [], roles: ['Data'],
    weights: { ...otherWeights, roles: 3, topics: 2, dates: 2, sectors: 0, locations: 3 }, ...changes,
  };
}

describe('profil enregistré par une version antérieure', () => {
  it('reprend le contrat, la ville et son importance', () => {
    expect(searchProfileSchema.parse(legacyProfile({ locations: ['Lyon'] }))).toEqual({
      ...DEFAULT_PROFILE, contracts: ['permanent'], city: 'Lyon', roles: ['Data'], weights: { ...DEFAULT_PROFILE.weights, sectors: 0, dates: 3, city: 4 },
    });
  });

  it('déplace les sujets dans les précisions, ou dans les métiers s’il n’y en avait pas', () => {
    const both = searchProfileSchema.parse(legacyProfile({ topics: ['Python', 'SQL'], locations: ['Lyon', 'Annecy'] }));
    expect(both.roles).toEqual(['Data']);
    expect(both.extra).toBe('Sujets et compétences : Python, SQL\nAutres lieux possibles : Annecy');
    const topicsOnly = searchProfileSchema.parse(legacyProfile({ roles: [], topics: ['Biotechnologies'] }));
    expect(topicsOnly).toMatchObject({ roles: ['Biotechnologies'], extra: '' });
    expect(isProfileReady(topicsOnly)).toBe(true);
  });

  it('ne convertit l’importance qu’une fois', () => {
    const once = searchProfileSchema.parse(legacyProfile());
    expect(searchProfileSchema.parse(once)).toEqual(once);
  });

  it('garde les autres lieux dans les précisions', () => {
    const profile = searchProfileSchema.parse(legacyProfile({ locations: ['Lyon', 'Grenoble', 'Annecy'], extra: 'Permis B' }));
    expect(profile.city).toBe('Lyon');
    expect(profile.extra).toBe('Permis B\nAutres lieux possibles : Grenoble, Annecy');
  });

  it('ne perd rien quand les précisions, les sujets et les lieux sont déjà pleins', () => {
    const full = Array.from({ length: 30 }, (_, i) => `${i}`.padEnd(80, 'x'));
    const profile = searchProfileSchema.parse(legacyProfile({ topics: full, locations: full, extra: 'x'.repeat(2000) }));
    expect(profile.extra).toBe(`${'x'.repeat(2000)}\nSujets et compétences : ${full.join(', ')}\nAutres lieux possibles : ${full.slice(1).join(', ')}`);
  });

  it('présente les éléments déplacés dans la langue de l’interface', () => {
    const french = { ...DEFAULT_PROFILE, extra: 'Permis B\nSujets et compétences : SQL\nAutres lieux possibles : Annecy' };
    const english = localizeLegacyNotes(french, 'en');
    expect(english.extra).toBe('Permis B\nTopics and skills: SQL\nOther possible locations: Annecy');
    expect(localizeLegacyNotes(english, 'en')).toEqual(english);
    expect(localizeLegacyNotes(english, 'fr')).toEqual(french);
  });

  it('laisse intacts un profil à jour et une valeur qui n’est pas un profil', () => {
    expect(upgradeProfile(DEFAULT_PROFILE)).toEqual(DEFAULT_PROFILE);
    for (const value of [null, undefined, 'texte', []]) expect(upgradeProfile(value)).toBe(value);
    expect(searchProfileSchema.safeParse(null).success).toBe(false);
  });
});

describe('updateProfile', () => {
  it('donne un poids au critère ignoré que l’on vient de remplir', () => {
    const next = updateProfile(DEFAULT_PROFILE, { companyTypes: ['startup'] });
    expect(next.weights.companyTypes).toBe(1);
    expect(DEFAULT_PROFILE.weights.companyTypes).toBe(0);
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

describe('ville', () => {
  it('donne un poids à la ville que l’on vient de remplir', () => {
    const ignored = { ...DEFAULT_PROFILE, weights: { ...DEFAULT_PROFILE.weights, city: 0 as const } };
    expect(updateProfile(ignored, { city: 'Lyon' }).weights.city).toBe(1);
  });

  it('refuse un temps de trajet hors liste', () => {
    expect(searchProfileSchema.safeParse({ ...DEFAULT_PROFILE, maxTravelMinutes: 45 }).success).toBe(true);
    expect(searchProfileSchema.safeParse({ ...DEFAULT_PROFILE, maxTravelMinutes: 7 }).success).toBe(false);
  });
});

describe('valeurs par défaut', () => {
  it('ne rend aucun critère obligatoire', () => {
    expect(Object.values(DEFAULT_PROFILE.weights).every((weight) => weight < MANDATORY)).toBe(true);
  });
});

describe('isProfileReady', () => {
  it('demande au moins un métier', () => {
    expect(isProfileReady(DEFAULT_PROFILE)).toBe(false);
    expect(isProfileReady({ ...DEFAULT_PROFILE, sectors: ['Santé'] })).toBe(false);
    expect(isProfileReady({ ...DEFAULT_PROFILE, roles: ['Data'] })).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { PORTALS, type Search } from './portals';

const NOWHERE: Search = { role: 'comptable', city: '', contracts: [], modes: [] };

/** Ouvre ce site sur une recherche, et rend ses paramètres. */
function visit(name: string, search: Partial<Search> = {}) {
  const { url, missing, apart } = PORTALS.find((portal) => portal.name === name)!.open({ ...NOWHERE, ...search });
  return { missing, apart, params: [...new URL(url).searchParams].map(([key, value]) => `${key}=${value}`) };
}
const query = (name: string, search: Partial<Search>) => new URL(PORTALS.find((portal) => portal.name === name)!.open({ ...NOWHERE, ...search }).url).search;

describe('sites d’offres du centre d’emploi', () => {
  it('protège les mots cherchés dans l’adresse', () => {
    for (const portal of PORTALS) {
      const url = new URL(portal.open({ ...NOWHERE, role: 'r&d #1', city: 'Aix & Marseille' }).url);
      expect(url.protocol).toBe('https:');
      expect(url.hash).toBe('');
      if (!portal.home) expect([...url.searchParams.values()].some((value) => value.startsWith('r&d #1'))).toBe(true);
    }
  });

  it('écrit les filtres d’Indeed comme le site', () => {
    expect(query('Indeed', { city: 'Lille', contracts: ['internship'] })).toBe('?q=comptable&l=Lille&sc=0kf%3Aattr%28VDTG7%29%3B');
    expect(query('Indeed', { city: 'Lille', contracts: ['internship', 'apprenticeship'] })).toBe('?q=comptable&l=Lille&sc=0kf%3Aattr%28CPAHG%7CVDTG7%252COR%29%3B');
    expect(visit('Indeed', { contracts: ['fixed_term'], modes: ['remote'] }).params).toContain('sc=0kf:attr(T9BXE)attr(DSQF7);');
    expect(visit('Indeed', { modes: ['onsite'] })).toEqual({ missing: ['modes'], apart: [], params: ['q=comptable'] });
  });

  it('écrit une phrase à LinkedIn, avec le code de l’agglomération', () => {
    const wanted = { contracts: ['internship', 'fixed_term'], modes: ['onsite', 'hybrid'] } as const;
    expect(visit('LinkedIn', { ...wanted, city: 'Lyon' })).toEqual({ missing: [], apart: [], params: ['keywords=comptable stage ou CDD présentiel ou hybride', 'geoId=90009674'] });
    expect(visit('LinkedIn', { city: 'Villeurbanne' }).params).toEqual(['keywords=comptable', 'geoId=90009674']);
    expect(visit('LinkedIn', { city: 'Saint-Denis (974)' }).params).toContain('geoId=90009686');
    expect(visit('LinkedIn', { city: 'Saint-Denis' }).params).toContain('geoId=90009659');
    expect(visit('LinkedIn', { city: 'Aurillac', contracts: ['permanent'] }).params).toEqual(['keywords=comptable CDI à Aurillac', 'geoId=105015875']);
    expect(visit('LinkedIn', { role: '  ', contracts: ['freelance'] }).params).toEqual(['keywords=freelance', 'geoId=105015875']);
  });

  it('connaît toutes les agglomérations de LinkedIn', () => {
    const codes = [['Paris', '59'], ['Metz', '56'], ['La Rochelle', '66'], ['Clermont-Ferrand', '72'], ['Saint-Étienne', '75'], ['Lens', '94'], ['Lille', '95'], ['Le Havre', '98'], ['Le Mans', '01'], ['Marseille', '03'], ['Toulon', '05']];
    for (const [city, end] of codes) expect([city, visit('LinkedIn', { city }).params[1].slice(-2)]).toEqual([city, end]);
  });

  it('donne à chaque site la commune telle qu’il la demande', () => {
    expect(query('France Travail', { city: 'Lille', contracts: ['permanent', 'fixed_term'] })).toBe('?motsCles=comptable%20CDI%20CDD&lieux=59350&rayon=10');
    expect(query('APEC', { city: 'Lille', contracts: ['permanent', 'fixed_term'] })).toBe('?q=comptable&l=lille-59&tc=cdi&tc=cdd');
    expect(visit('APEC', { city: 'Saint-Étienne' }).params).toContain('l=saint-etienne-42');
    expect(visit('HelloWork', { city: 'Lille', contracts: ['internship', 'apprenticeship'] }).params).toEqual(['k=comptable', 'l=Lille', 'c=Stage', 'c=Alternance']);
  });

  it('ne donne un lieu à JobTeaser que s’il connaît son identifiant', () => {
    const { params, missing } = visit('JobTeaser', { city: 'Lyon', contracts: ['fixed_term', 'internship'], modes: ['hybrid'] });
    expect(missing).toEqual([]);
    expect(params).toEqual([
      'q=comptable', 'lat=45.757814', 'lng=4.832011', 'localized_location=Lyon, Rhône, France',
      'location=France::Auvergne-Rhône-Alpes::Rhône::Lyon::_bG9jYWxpdHk6ZnI6Y2l0eTp3MlM4Zlk2Zks0SU96blhXTFRxVWxiMjFuanc9', 'radius=30', 'contract=cdd', 'contract=internship', 'remote_types=remote_partial',
    ]);
    for (const city of ['Paris', 'Bordeaux', 'Marseille', 'Rouen', 'Strasbourg', 'Nice', 'Nantes', 'Montpellier', 'Toulouse', 'Angers', 'Limoges', 'Perpignan', 'Brest']) {
      expect([city, visit('JobTeaser', { city }).params[3].split(',')[0]]).toEqual([city, `localized_location=${city}`]);
    }
    expect(visit('JobTeaser', { city: 'Roubaix' }).params).toContain('localized_location=Lille, Nord, France');
    expect(visit('JobTeaser', { city: 'Grenoble' })).toEqual({ missing: ['city'], apart: [], params: ['q=comptable'] });
  });

  it('coche le télétravail sur les sites qui ont ce filtre', () => {
    expect(visit('HelloWork', { modes: ['hybrid', 'remote'] }).params).toEqual(['k=comptable', 't=Partiel', 't=Occasionnel', 't=Complet']);
    expect(visit('HelloWork', { modes: ['onsite'] }).params).toEqual(['k=comptable', 't=Pas_teletravail']);
    expect(visit('APEC', { modes: ['onsite', 'hybrid'] }).params).toEqual(['q=comptable', 'teletravail=pas-autorise', 'teletravail=partiel', 'teletravail=ponctuel']);
    expect(visit('JobTeaser', { modes: ['remote'] }).params).toEqual(['q=comptable', 'remote_types=remote_full']);
  });

  it('n’ajoute sur France Travail que les contrats qui s’additionnent', () => {
    expect(visit('France Travail', { contracts: ['internship', 'fixed_term'] })).toEqual({ missing: [], apart: ['internship'], params: ['motsCles=comptable CDD'] });
    expect(visit('France Travail', { contracts: ['internship', 'apprenticeship'] })).toEqual({ missing: [], apart: ['apprenticeship'], params: ['motsCles=comptable stage'] });
    expect(visit('France Travail', { contracts: ['internship'], modes: ['hybrid', 'remote'] })).toEqual({ missing: [], apart: [], params: ['motsCles=comptable stage télétravail'] });
    expect(visit('France Travail', { modes: ['onsite', 'hybrid'] }).params).toEqual(['motsCles=comptable']);
  });

  it('dit ce qu’il reste à choisir, plutôt que de cacher des offres', () => {
    expect(visit('France Travail', { city: 'Atlantide' })).toEqual({ missing: ['city'], apart: [], params: ['motsCles=comptable'] });
    expect(visit('APEC', { contracts: ['freelance', 'permanent'] })).toEqual({ missing: ['contracts'], apart: [], params: ['q=comptable'] });
    expect(visit('JobTeaser', { modes: ['onsite', 'hybrid'] })).toEqual({ missing: ['modes'], apart: [], params: ['q=comptable'] });
    for (const { home, name, open } of PORTALS) if (!home) expect([name, open({ ...NOWHERE, modes: ['onsite', 'hybrid', 'remote'] }).missing]).toEqual([name, []]);
  });
});

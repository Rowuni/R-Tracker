import { describe, expect, it } from 'vitest';
import { INDUSTRIES, industryOf } from './industries';
import { localityOf, placeOfCompany } from './places';

const label = (location: string, remote = false) => localityOf(location, remote).label;

describe('lieux', () => {
  it.each([
    ['Paris 15e', 'Paris 15e'], ['paris 15ème', 'Paris 15e'], ['PARIS 15', 'Paris 15e'], ['75015 Paris', 'Paris 15e'], ['Paris (75015)', 'Paris 15e'], ['Paris 75116', 'Paris 16e'], ['Paris 1er', 'Paris 1er'], ['15e arrondissement, Paris', 'Paris 15e'],
    ['Paris', 'Paris'], ['Paris (75)', 'Paris'], ['Paris, Île-de-France, France', 'Paris'], ['Hybride, Paris', 'Paris'], ['Lyon 3e', 'Lyon 3e'], ['69003 Lyon', 'Lyon 3e'], ['13008 Marseille', 'Marseille 8e'],
    ['Lyon / Paris', 'Lyon'], ['nantes', 'Nantes'], ['Boulogne-Billancourt (92100)', 'Boulogne-Billancourt'], ['La Défense', 'La Défense'], ['Aix-en-Provence, France', 'Aix-en-Provence'], ['Nantes Cedex 3', 'Nantes'],
  ])('lit « %s »', (location, expected) => expect(label(location)).toBe(expected));

  it('réunit les écritures d’un même lieu, et garde les quartiers d’une ville voisins', () => {
    expect(new Set(['Paris 15e', '75015 Paris', 'paris 15'].map((l) => localityOf(l).key)).size).toBe(1);
    expect(localityOf('Paris 8e').city).toBe(localityOf('Paris 15e').city);
    expect(localityOf('Puteaux').city).toBe('paris');
    expect(localityOf('94200 Ivry').city).toBe('paris');
  });

  it('range à part le télétravail et ce qui n’a pas de lieu', () => {
    expect(label('Télétravail')).toBe('du Télétravail');
    expect(label('', true)).toBe('du Télétravail');
    expect(label('Remote, France')).toBe('du Télétravail');
    expect(localityOf('').key).toBe('');
    expect(label('Bordeaux, télétravail partiel', true)).toBe('Bordeaux');
  });

  it('prend le lieu de la plus ancienne candidature qui en donne un', () => {
    expect(placeOfCompany([{ location: '', workMode: '' }, { location: 'Lille', workMode: '' }, { location: 'Paris', workMode: '' }]).label).toBe('Lille');
    expect(placeOfCompany([]).key).toBe('');
  });
});

describe('secteurs', () => {
  const of = (company: string, tags: string[] = [], position = 'Stage') => industryOf(company, [{ tags, position }]);

  it.each([
    ['BNP Paribas', 'finance'], ['Orange', 'telecom'], ['Thales', 'aerospace'], ['SNCF', 'transport'], ['Ubisoft', 'media'], ['Groupe Bel', 'food'], ['Capgemini', 'tech'],
    ['Quartz Banque', 'finance'], ['Azur Télécom', 'telecom'], ['Clinique du Parc', 'health'], ['Zénith Énergie', 'energy'], ['Mairie de Récif', 'public'], ['Université Jade', 'education'], ['Chantier Basalte', 'construction'],
  ])('reconnaît %s', (company, industry) => expect(of(company)).toBe(industry));

  it('lit aussi les étiquettes, puis l’intitulé du poste', () => {
    expect(of('Talweg', ['Assurance'])).toBe('finance');
    expect(of('Talweg', [], 'Data analyst, secteur hospitalier et santé')).toBe('health');
    expect(of('Talweg Énergie', ['Python'], 'Data analyst en banque')).toBe('energy');
  });

  it('ne devine rien quand ce n’est pas clair', () => {
    expect(of('Talweg')).toBeNull();
    expect(of('Talweg', ['Python', 'SQL'], 'Data analyst')).toBeNull();
    expect(of('Talweg', [], 'Chargé d’affaires commerciales')).toBeNull();
    expect(of('Talweg', ['Banque', 'Santé'])).toBeNull();
  });

  it('a un nom pour chaque secteur', () => expect(new Set(INDUSTRIES).size).toBe(14));
});

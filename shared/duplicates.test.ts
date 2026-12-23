import { describe, expect, it } from 'vitest';
import { makeApp } from '../test/fixtures';
import { createOfferIndex, findDuplicates } from './duplicates';

const draft = (company: string, position = '', url = '', location = '') => ({ company, position, url, location });

describe('findDuplicates', () => {
  const acmeData = makeApp({ company: 'Acme', position: 'Stage Data', url: 'https://jobs.acme.example/offres/42?utm_source=x', updatedAt: '2026-01-02' });
  const acmeWeb = makeApp({ company: 'ACME', position: 'Stage Web', updatedAt: '2026-01-03' });
  const other = makeApp({ company: 'Globex', position: 'Stage Data' });
  const apps = [other, acmeWeb, acmeData];

  it('ne signale rien tant que rien n’est saisi', () => {
    expect(findDuplicates(draft('  '), apps)).toEqual([]);
  });

  it('classe la même annonce, puis le même poste, puis la même entreprise', () => {
    const found = findDuplicates(draft('acmé', 'stage data'), apps);
    expect(found.map((m) => [m.application.id, m.reason])).toEqual([[acmeData.id, 'offer'], [acmeWeb.id, 'company']]);
  });

  it('reconnaît une annonce par son lien, même sous un autre nom', () => {
    const found = findDuplicates(draft('Acme Corp', '', 'https://www.jobs.acme.example/offres/42'), apps);
    expect(found[0]).toMatchObject({ application: { id: acmeData.id }, reason: 'url' });
  });

  it('ignore les entreprises différentes', () => {
    expect(findDuplicates(draft('Initech', 'Stage Data'), apps)).toEqual([]);
  });

  it('ne tient pas un même poste dans une autre ville pour la même offre', () => {
    const lyon = makeApp({ company: 'Acme', position: 'Stage Data', location: 'Lyon' });
    expect(findDuplicates(draft('Acme', 'Stage Data', '', 'Paris'), [lyon])[0]?.reason).toBe('company');
    expect(findDuplicates(draft('Acme', 'Stage Data', '', 'Lyon (69)'), [lyon])[0]?.reason).toBe('offer');
  });

  it('sans lieu d’un côté, s’en remet au lien de l’annonce', () => {
    const lyon = makeApp({ company: 'Acme', position: 'Stage Data', location: 'Lyon', url: 'https://acme.example/jobs/1' });
    expect(findDuplicates(draft('Acme', 'Stage Data'), [lyon])[0]?.reason).toBe('company');
    expect(findDuplicates(draft('Acme', 'Stage Data', 'https://acme.example/jobs/2'), [lyon])[0]?.reason).toBe('company');
    expect(findDuplicates(draft('Acme', 'Stage Data', 'https://acme.example/jobs/1'), [lyon])[0]?.reason).toBe('url');
  });
});

describe('createOfferIndex', () => {
  const offer = (location?: string, url?: string) => ({ company: 'Acme', position: 'Stage Data', location, url });
  const ad = 'https://acme.example/jobs/1';

  it('accepte le même poste dans une autre ville', () => {
    const index = createOfferIndex([offer('Lyon')]);
    expect(index.add(offer('Paris'))).toBe(true);
    expect(index.add(offer('paris'))).toBe(false);
    expect(index.add(offer('Lyon'))).toBe(false);
  });

  it.each([
    ['Paris', 'Paris, Île-de-France, France'],
    ['75008 Paris', 'Paris 8e'],
    ['Lyon (69)', 'Lyon, Auvergne-Rhône-Alpes'],
    ['Saint-Étienne', 'saint etienne'],
    ['Paris 8e Arrondissement', 'Paris, Île-de-France'],
    ['Lyon, France', 'Lyon, Auvergne-Rhône-Alpes'],
    ['Lyon (France)', 'Lyon'],
    ['Lyon (Hybride)', 'Lyon, Auvergne-Rhône-Alpes'],
    ['Puteaux Cedex', 'Puteaux, Île-de-France'],
    ['Hybride, Lyon', 'Lyon'],
    ['Télétravail partiel - Lyon', 'Lyon'],
    ['Lyon - Sur site', 'Lyon'],
    ['75 - PARIS 08', 'Paris'],
  ])('reconnaît « %s » et « %s » comme le même lieu', (first, second) => {
    expect(createOfferIndex([offer(first)]).add(offer(second))).toBe(false);
  });

  it.each([
    ['Saint-Denis', 'Saint-Étienne'],
    ['Paris, Île-de-France, France', 'Nanterre, Île-de-France, France'],
    ['Paris', 'Villeparisis'],
    ['Sainte-Foy-lès-Lyon', 'Lyon'],
    ['Joué-lès-Tours', 'Tours'],
    ['Saint-Ouen, Seine-Saint-Denis', 'Saint-Denis'],
    ['Télétravail', 'Lyon'],
  ])('distingue « %s » et « %s »', (first, second) => {
    expect(createOfferIndex([offer(first)]).add(offer(second))).toBe(true);
  });

  it('tient le même lien d’annonce pour un doublon, même avec un autre lieu', () => {
    expect(createOfferIndex([offer('Villeurbanne', ad)]).add(offer('Lyon', `${ad}?utm_source=x`))).toBe(false);
  });

  it('sans lieu d’un côté, ne voit un doublon qu’avec le même lien d’annonce', () => {
    expect(createOfferIndex([offer('Lyon')]).add(offer(''))).toBe(true);
    expect(createOfferIndex([offer()]).add(offer('Lyon'))).toBe(true);
    expect(createOfferIndex([offer('Lyon', ad)]).add(offer('', 'https://acme.example/jobs/2'))).toBe(true);
    expect(createOfferIndex([offer('Lyon', ad)]).add(offer('', `${ad}?utm_source=x`))).toBe(false);
    expect(createOfferIndex([offer('', ad)]).add(offer('Lyon', ad))).toBe(false);
  });

  it('sans lieu des deux côtés, tient le même poste pour un doublon', () => {
    expect(createOfferIndex([offer()]).add(offer(''))).toBe(false);
  });

  it('ne retient pas un doublon, qui masquerait ensuite une autre offre', () => {
    const index = createOfferIndex([offer('', ad)]);
    expect(index.add(offer('Lyon', ad))).toBe(false);
    expect(index.add(offer('Lyon'))).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { parseTags } from './import/normalizers';
import { duplicateKey, matchesSearch, normalizeText, offerUrlKey } from './text';

describe('normalizeText', () => {
  it('retire accents et ponctuation', () => {
    expect(normalizeText('  Société Générale — Paris!  ')).toBe('societe generale paris');
  });

  it('distingue C, C++ et C#', () => {
    expect(new Set([normalizeText('C'), normalizeText('C++'), normalizeText('C#')]).size).toBe(3);
    expect(duplicateKey('Acme', 'Dev C++')).not.toBe(duplicateKey('Acme', 'Dev C#'));
    expect(parseTags('C, C++, C#')).toEqual(['C', 'C++', 'C#']);
  });

  it('conserve les alphabets non latins', () => {
    expect(normalizeText('Яндекс')).toBe('яндекс');
    expect(duplicateKey('Яндекс', '')).not.toBe(duplicateKey('腾讯', ''));
  });
});

describe('matchesSearch', () => {
  it('cherche chaque mot, sans accents ni casse', () => {
    expect(matchesSearch(['Doctolib', 'Stage Data Engineer'], 'data doctolib')).toBe(true);
    expect(matchesSearch(['Doctolib'], 'qonto')).toBe(false);
    expect(matchesSearch(['Doctolib'], '  ')).toBe(true);
  });

  it('ne correspond pas à tout pour une recherche non latine', () => {
    expect(matchesSearch(['Doctolib'], 'Яндекс')).toBe(false);
    expect(matchesSearch(['Яндекс'], 'яндекс')).toBe(true);
  });
});

describe('offerUrlKey', () => {
  it('reconnaît une même annonce malgré le suivi, l’ancre ou le protocole', () => {
    const key = offerUrlKey('https://www.acme.example/jobs/42/?utm_source=indeed&lang=fr#postuler');
    expect(key).toBe('acme.example/jobs/42?lang=fr');
    expect(offerUrlKey('http://acme.example/jobs/42?lang=fr&trk=abc')).toBe(key);
  });

  it('distingue deux annonces et ignore les pages génériques', () => {
    expect(offerUrlKey('https://jobs.example/view?id=1')).not.toBe(offerUrlKey('https://jobs.example/view?id=2'));
    expect(offerUrlKey('https://acme.example/careers')).toBe('');
    expect(offerUrlKey('pas une adresse')).toBe('');
  });

  it('reconnaît une annonce LinkedIn, Indeed ou Welcome to the Jungle sous ses différentes adresses', () => {
    const linkedin = offerUrlKey('https://www.linkedin.com/jobs/view/4123456789/');
    expect(linkedin).toBe('linkedin.com/jobs/view/4123456789');
    expect(offerUrlKey('https://fr.linkedin.com/jobs/view/stage-data-engineer-at-acme-4123456789?eBP=xyz&refId=1')).toBe(linkedin);
    expect(offerUrlKey('https://www.linkedin.com/jobs/search/?currentJobId=4123456789&keywords=data')).toBe(linkedin);
    expect(offerUrlKey('https://www.linkedin.com/jobs/search/?keywords=data')).toBe('');

    const indeed = offerUrlKey('https://fr.indeed.com/viewjob?jk=a1b2c3d4e5f6a7b8&from=serp');
    expect(indeed).toBe('indeed.com/viewjob?jk=a1b2c3d4e5f6a7b8');
    expect(offerUrlKey('https://www.indeed.com/rc/clk?jk=a1b2c3d4e5f6a7b8&bb=xyz')).toBe(indeed);
    expect(offerUrlKey('https://fr.indeed.com/emplois?q=data&vjk=a1b2c3d4e5f6a7b8')).toBe(indeed);

    const wttj = offerUrlKey('https://www.welcometothejungle.com/fr/companies/acme/jobs/stage-data_paris');
    expect(wttj).toBe('welcometothejungle.com/companies/acme/jobs/stage-data_paris');
    expect(offerUrlKey('https://www.welcometothejungle.com/en/companies/acme/jobs/stage-data_paris?q=1')).toBe(wttj);
  });
});

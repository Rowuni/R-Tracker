import { describe, expect, it } from 'vitest';
import { makeApp } from '../test/fixtures';
import { findDuplicates } from './duplicates';

const draft = (company: string, position = '', url = '') => ({ company, position, url });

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
});

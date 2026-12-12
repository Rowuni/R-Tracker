import { describe, expect, it } from 'vitest';
import type { PageSnapshot } from './collect';
import { MESSAGES } from './messages';
import { cleanOfferUrl, findJobPosting, htmlToText, snapshotToDraft, sourceOf } from './offer';

function page(overrides: Partial<PageSnapshot> = {}): PageSnapshot {
  return {
    url: 'https://example.com/jobs/1',
    title: '',
    jsonLd: [],
    meta: {},
    h1: '',
    site: { title: '', company: '', location: '', workplace: '', description: '' },
    selection: '',
    ...overrides,
  };
}

const POSTING = {
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Stage Data Analyst &amp; BI',
  description: '<p>Vos missions :</p><ul><li>Construire des tableaux de bord</li><li>Analyser l&#39;usage</li></ul>',
  hiringOrganization: { '@type': 'Organization', name: 'Ondine Eau' },
  jobLocation: [{ '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Lyon', addressCountry: 'FR' } }],
  jobLocationType: 'TELECOMMUTE',
  validThrough: '2027-01-15T23:59:00+01:00',
  baseSalary: { '@type': 'MonetaryAmount', currency: 'EUR', value: { '@type': 'QuantitativeValue', minValue: 1200, maxValue: 1400, unitText: 'MONTH' } },
};

describe('lecture d’une annonce', () => {
  it('lit le JSON-LD schema.org (Welcome to the Jungle, HelloWork, APEC…)', () => {
    const draft = snapshotToDraft(page({
      url: 'https://www.welcometothejungle.com/fr/companies/ondine/jobs/stage-data?q=abc&utm_source=newsletter#apply',
      jsonLd: ['{ pas du json', JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, POSTING] })],
      selection: 'Poste ouvert aux alternants',
    }));
    expect(draft).toEqual({
      company: 'Ondine Eau',
      position: 'Stage Data Analyst & BI',
      location: 'Lyon',
      url: 'https://www.welcometothejungle.com/fr/companies/ondine/jobs/stage-data?q=abc',
      source: 'Welcome to the Jungle',
      workMode: 'remote',
      salary: '1 200–1 400 EUR / mois',
      deadline: '2027-01-15',
      notes: 'Poste ouvert aux alternants\n\nVos missions :\n• Construire des tableaux de bord\n• Analyser l\'usage',
    });
    expect(snapshotToDraft(page({ jsonLd: [JSON.stringify(POSTING)] }), 'en').salary).toBe('1,200–1,400 EUR / month');
    expect(snapshotToDraft(page({ jsonLd: [JSON.stringify({ ...POSTING, validThrough: 'bientôt' })] })).deadline).toBe('');
  });

  it('LinkedIn : champs de la page et adresse stable de l’offre', () => {
    const draft = snapshotToDraft(page({
      url: 'https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=data&refId=xyz',
      title: '(3) Stage Data | Acme | LinkedIn',
      site: { title: 'Stage Data', company: 'Acme', location: 'Paris, Île-de-France, France · il y a 2 jours · 87 candidats', workplace: 'Hybride', description: 'À propos de l’offre' },
    }));
    expect(draft).toMatchObject({
      company: 'Acme',
      position: 'Stage Data',
      location: 'Paris, Île-de-France, France',
      url: 'https://www.linkedin.com/jobs/view/4012345678/',
      source: 'LinkedIn',
      workMode: 'Hybride',
      notes: 'À propos de l’offre',
    });
  });

  it('Indeed : identifiant de l’offre dans l’adresse', () => {
    expect(cleanOfferUrl('https://fr.indeed.com/jobs?q=data&l=Lyon&vjk=a1b2c3d4')).toBe('https://fr.indeed.com/viewjob?jk=a1b2c3d4');
    expect(cleanOfferUrl('https://www.linkedin.com/jobs/view/stage-data-at-acme-4012345678?trk=public')).toBe('https://www.linkedin.com/jobs/view/4012345678/');
  });

  it('ailleurs : métadonnées, titre de la page et lien canonique', () => {
    const draft = snapshotToDraft(page({
      url: 'https://jobs.acme.io/offres/42?gclid=1',
      title: 'Stage Marketing – Acme Careers',
      meta: { canonical: '/offres/42-stage-marketing', 'og:description': 'Rejoignez-nous' },
    }));
    expect(draft).toMatchObject({
      company: '',
      position: 'Stage Marketing',
      url: 'https://jobs.acme.io/offres/42-stage-marketing',
      source: 'jobs.acme.io',
      notes: 'Rejoignez-nous',
    });
  });

  it('écourte les longues descriptions', () => {
    const long = `<p>${'mot '.repeat(1000)}</p>`;
    const { notes } = snapshotToDraft(page({ jsonLd: [JSON.stringify({ ...POSTING, description: long })] }));
    expect(notes.length).toBeLessThanOrEqual(1_501);
    expect(notes.endsWith('…')).toBe(true);
  });

  it('outils', () => {
    expect(findJobPosting(['[]', JSON.stringify([{ '@type': ['Thing', 'JobPosting'], title: 'X' }])])).toMatchObject({ title: 'X' });
    expect(findJobPosting(['{"@type":"Organization"}'])).toBeNull();
    expect(htmlToText('A&nbsp;&amp;&#x20AC;<br>B')).toBe('A &€\nB');
    expect(sourceOf('https://candidat.francetravail.fr/offres/1')).toBe('France Travail');
    expect(sourceOf('pas une adresse')).toBe('');
    expect(cleanOfferUrl('pas une adresse')).toBe('pas une adresse');
  });

  it('textes de la fenêtre traduits', () => {
    expect(Object.keys(MESSAGES.en).sort()).toEqual(Object.keys(MESSAGES.fr).sort());
  });
});

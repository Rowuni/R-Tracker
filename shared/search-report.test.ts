import type { Content } from 'pdfmake/interfaces';
import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeEvent } from '../test/fixtures';
import type { Application, ApplicationEvent } from './schema';
import { buildSearchReport, periodProblem, searchReportDocument, type DrawnText, type ReportPeriod } from './search-report';

const TODAY = '2026-11-12';
const A4_WIDTH = 595.28;
const PERIOD: ReportPeriod = { from: '2026-08-14', to: TODAY };

/** À la place du dessin, qui demande un navigateur. */
const draw = ({ text, width, bold, link }: DrawnText) => ({ image: `dessin:${text}`, width, bold, link });

const report = (apps: Application[], events: ApplicationEvent[] = [], period = PERIOD) =>
  buildSearchReport(apps, events, PIPELINE, period, `${TODAY}T12:00`);

describe('periodProblem', () => {
  it('accepte une période d’un seul jour', () => {
    expect(periodProblem({ from: TODAY, to: TODAY })).toBeNull();
  });

  it('refuse une date incomplète ou des dates inversées', () => {
    expect(periodProblem({ from: '', to: TODAY })).toBe('invalid');
    expect(periodProblem({ from: '2026-02-30', to: TODAY })).toBe('invalid');
    expect(periodProblem({ from: TODAY, to: '2026-01-01' })).toBe('reversed');
  });
});

describe('buildSearchReport', () => {
  it('donne une ligne par démarche, dans l’ordre des dates', () => {
    const app = makeApp({ company: 'Acme', position: 'Dev', status: 'interview', appliedAt: '2026-10-01', source: 'LinkedIn', location: 'Lyon' });
    const events = [
      makeEvent({ applicationId: app.id, type: 'interview', date: '2026-10-20T14:00' }),
      makeEvent({ applicationId: app.id, type: 'follow_up', date: '2026-10-10' }),
      makeEvent({ applicationId: app.id, type: 'call', date: '2026-10-12T09:30' }),
      makeEvent({ applicationId: app.id, type: 'email', date: '2026-10-11' }),
    ];
    const result = report([app], events);
    expect(result.lines.map((l) => [l.date, l.action])).toEqual([
      ['2026-10-01', 'Candidature envoyée'],
      ['2026-10-10', 'Relance'],
      ['2026-10-11', 'Échange par e-mail'],
      ['2026-10-12', 'Échange téléphonique'],
      ['2026-10-20', 'Entretien'],
    ]);
    expect(result.lines[0]).toMatchObject({ company: 'Acme', position: 'Dev', source: 'LinkedIn', location: 'Lyon', outcome: 'Entretien' });
    expect(result.counts).toEqual({ applications: 1, followUps: 1, exchanges: 2, interviews: 1 });
  });

  it('place la candidature avant une autre démarche du même jour', () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const result = report([app], [makeEvent({ applicationId: app.id, type: 'call', date: '2026-10-01T08:00' })]);
    expect(result.lines.map((l) => l.action)).toEqual(['Candidature envoyée', 'Échange téléphonique']);
  });

  it('garde les bornes de la période et écarte le reste', () => {
    const dates = ['2026-08-13', '2026-08-14', TODAY, '2026-11-13'];
    const result = report(dates.map((appliedAt) => makeApp({ status: 'applied', appliedAt })));
    expect(result.lines.map((l) => l.date)).toEqual(['2026-08-14', TODAY]);
  });

  it('n’annonce pas une démarche à venir, même si la période va plus loin', () => {
    const app = makeApp({ status: 'interview', appliedAt: '2026-10-01' });
    const events = [makeEvent({ applicationId: app.id, type: 'interview', date: '2026-11-20T10:00' })];
    expect(report([app], events, { from: PERIOD.from, to: '2026-12-31' }).counts.interviews).toBe(0);
  });

  it('attend l’heure d’un entretien prévu le jour même', () => {
    const app = makeApp({ status: 'interview', appliedAt: '2026-10-01' });
    const events = ['T09:00', 'T18:00', ''].map((time) => makeEvent({ applicationId: app.id, type: 'interview', date: `${TODAY}${time}` }));
    expect(report([app], events).counts.interviews).toBe(2);
  });

  it('n’annonce pas l’envoi d’une candidature revenue en prospection, et le signale', () => {
    const back = makeApp({ status: 'to_apply', appliedAt: '2026-10-01' });
    const old = makeApp({ status: 'to_apply', appliedAt: '2026-01-01' });
    const result = report([back, old], [makeEvent({ applicationId: back.id, type: 'call', date: '2026-10-02' })]);
    expect(result.lines.map((l) => [l.action, l.outcome])).toEqual([['Échange téléphonique', '']]);
    expect(result).toMatchObject({ returned: 1, undated: 0, counts: { applications: 0 } });
  });

  it('ne dit pas qu’une candidature abandonnée a été retirée par le candidat', () => {
    expect(report([makeApp({ status: 'withdrawn', appliedAt: '2026-10-01' })]).lines[0].outcome).toBe('Candidature sans suite');
  });

  it('compte à part les candidatures envoyées sans date, sans leur en inventer une', () => {
    const result = report([makeApp({ status: 'applied', appliedAt: null }), makeApp({ status: 'idea' }), makeApp({ status: 'rejected' })]);
    expect(result.lines).toEqual([]);
    expect(result.undated).toBe(1);
  });

  it('signale à part un refus ou un abandon sans date, sauf une offre écartée avant l’envoi', () => {
    const imported = ['rejected', 'withdrawn'].map((status) => makeApp({ status }));
    const dismissed = ['rejected', 'withdrawn'].map((status) => makeApp({ status }));
    const cleared = makeApp({ status: 'rejected' });
    const dated = makeApp({ status: 'rejected', appliedAt: '2026-10-01' });
    const events = [
      ...imported.map((app) => makeEvent({ applicationId: app.id, type: 'created', toStatus: app.status })),
      ...dismissed.map((app) => makeEvent({ applicationId: app.id, type: 'status_change', fromStatus: 'to_apply', toStatus: app.status })),
      makeEvent({ applicationId: cleared.id, type: 'status_change', fromStatus: 'to_apply', toStatus: 'applied' }),
      makeEvent({ applicationId: cleared.id, type: 'status_change', fromStatus: 'applied', toStatus: 'rejected' }),
    ];
    const result = report([...imported, ...dismissed, cleared, dated], events);
    expect(result).toMatchObject({ undated: 0, closedUndated: 3 });
    expect(result.lines).toHaveLength(1);
  });

  it('ignore les notes, l’historique interne et les événements des candidatures non exportées', () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const events = [
      ...(['note', 'other', 'created', 'status_change'] as const).map((type) => makeEvent({ applicationId: app.id, type, date: '2026-10-02' })),
      makeEvent({ applicationId: 'filtree', type: 'interview', date: '2026-10-02' }),
    ];
    expect(report([app], events).lines).toHaveLength(1);
  });
});

describe('searchReportDocument', () => {
  const app = makeApp({
    company: 'Acme', position: 'Dev', status: 'applied', appliedAt: '2026-10-01', url: 'https://example.com/offre',
    notes: 'NOTE PRIVÉE', contactName: 'CONTACT PRIVÉ', contactEmail: 'prive@example.com', salary: 'SALAIRE PRIVÉ', nextAction: 'ACTION PRIVÉE', tags: ['ETIQUETTE PRIVÉE'],
  });
  const event = makeEvent({ applicationId: app.id, type: 'call', date: '2026-10-02', title: 'TITRE PRIVÉ', description: 'DESCRIPTION PRIVÉE' });
  const content = (identity = { name: '', identifier: '' }) =>
    JSON.stringify(searchReportDocument(report([app], [event]), PERIOD, identity, TODAY, draw));

  it('écrit la période et les démarches avec des dates françaises', () => {
    const text = content();
    expect(text).toContain('Du 14/08/2026 au 12/11/2026, établi le 12/11/2026');
    expect(text).toContain('01/10/2026');
    expect(text).toContain('Acme');
    expect(text).toContain('https://example.com/offre');
  });

  it('ne contient aucune donnée personnelle du suivi', () => {
    expect(content()).not.toMatch(/PRIV|prive@/);
  });

  it('n’affiche l’identité que si elle est saisie', () => {
    expect(content()).not.toMatch(/Nom :|Identifiant/);
    const text = content({ name: ' Camille Exemple ', identifier: '0000000X' });
    expect(text).toContain('Nom : Camille Exemple');
    expect(text).toContain('Identifiant France Travail : 0000000X');
  });

  it('ne compte que les démarches présentes', () => {
    expect(content()).toContain('Candidatures envoyées : 1   |   Échanges avec un employeur : 1');
    expect(content()).not.toMatch(/Entretiens|Relances/);
  });

  it('nomme l’entreprise même sans poste, et garde le lien de l’offre', () => {
    const apps = [
      makeApp({ company: 'Sans poste', status: 'applied', appliedAt: '2026-10-01' }),
      makeApp({ company: 'Avec lien', status: 'applied', appliedAt: '2026-10-02', url: 'https://example.com/lien' }),
    ];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: '', identifier: '' }, TODAY, draw));
    expect(text).toContain('Sans poste');
    expect(text).toContain('"text":"Voir l’offre","link":"https://example.com/lien"');
  });

  it('donne à chaque colonne une largeur fixe, dans les limites de la page', () => {
    const { content: blocks, pageMargins } = searchReportDocument(report([app]), PERIOD, { name: '', identifier: '' }, TODAY, draw);
    const table = (blocks as Content[]).flatMap((block) => (typeof block === 'object' && 'table' in block ? [block.table] : []))[0];
    const widths = table?.widths as number[];
    const [left, , right] = pageMargins as number[];
    // pdfmake élargit une colonne « * » ou « auto » jusqu'à son mot le plus long.
    expect(widths.every((width) => typeof width === 'number')).toBe(true);
    const cellPadding = 8;
    expect(widths.reduce((sum, width) => sum + width + cellPadding, 0)).toBeLessThanOrEqual(A4_WIDTH - left - right);
  });

  it('retire les emojis, absents de la police du PDF, et garde le reste du texte', () => {
    const apps = [makeApp({
      company: '🚀 Acme™ 👩🏽‍💻', position: 'Dev ✨ C++ n°1 ❤️ 🇫🇷', source: 'Salon 1️⃣', location: 'Lyon\u202f3', status: 'applied', appliedAt: '2026-10-01',
    })];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: 'Camille 🙂 Exemple', identifier: '' }, TODAY, draw));
    expect(text).toContain('"text":"Acme™"');
    expect(text).toContain('"text":"Dev C++ n°1"');
    expect(text).toContain('"stack":[{"text":"Salon 1"},{"text":"Lyon\u00a03"}]');
    expect(text).toContain('Nom : Camille Exemple');
  });

  it('garde le lien d’une offre dont le poste ne contient que des emojis', () => {
    const apps = [makeApp({ company: 'Acme', position: '🚀', status: 'applied', appliedAt: '2026-10-01', url: 'https://example.com/lien' })];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: '', identifier: '' }, TODAY, draw));
    expect(text).toContain('"text":"Voir l’offre","link":"https://example.com/lien"');
  });

  it('dessine seulement les textes que la police du PDF ne sait pas écrire', () => {
    const apps = [
      makeApp({ company: '株式会社サンプル', position: 'Développeur·se « Œuvre » €', source: 'شركة مثال', location: 'Łódź', status: 'applied', appliedAt: '2026-10-01' }),
      makeApp({ company: 'Globex', position: 'Junior → senior', status: 'applied', appliedAt: '2026-10-02', url: 'https://example.com/lien' }),
    ];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: '王小明', identifier: '' }, TODAY, draw));
    expect(text.match(/dessin:[^"]*/g)).toEqual(['dessin:Nom : 王小明', 'dessin:株式会社サンプル', 'dessin:شركة مثال', 'dessin:Junior → senior']);
    expect(text).toContain('"image":"dessin:株式会社サンプル","width":141,"bold":true');
    expect(text).toContain('"image":"dessin:Junior → senior","width":141,"link":"https://example.com/lien"');
  });

  it('écrit en texte les majuscules grecques et les lettres vietnamiennes', () => {
    const apps = [makeApp({ company: 'ΑΘΗΝΑ Άλφα Όμικρον', position: 'Kỹ sư, lương ƠƯ', status: 'applied', appliedAt: '2026-10-01' })];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: '', identifier: '' }, TODAY, draw));
    expect(text).not.toContain('dessin:');
  });

  it('garde une flèche écrite comme un emoji, et recompose les accents', () => {
    const apps = [makeApp({ company: 'Socie\u0301te\u0301', position: 'Paris ➡️ Lyon ↔ Nice', status: 'applied', appliedAt: '2026-10-01' })];
    const text = JSON.stringify(searchReportDocument(report(apps), PERIOD, { name: '', identifier: '' }, TODAY, draw));
    expect(text).toContain('"text":"Société"');
    expect(text).toContain('dessin:Paris ➡ Lyon ↔ Nice');
  });
});

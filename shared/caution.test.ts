import { describe, expect, it } from 'vitest';
import { makeApp, makeEvent, PIPELINE } from '../test/fixtures';
import { cautionSignals } from './caution';
import type { Application, ApplicationEvent } from './schema';

const TODAY = '2026-06-01';
const ids = (app: Application, others: Application[] = [], events: ApplicationEvent[] = []) =>
  cautionSignals(app, [app, ...others], events, TODAY, PIPELINE).map((s) => s.id);
const ad = (notes: string, overrides: Partial<Application> = {}) => makeApp({ notes, ...overrides });

describe('signes d’arnaque', () => {
  it.each([
    ['Des frais de dossier de 40 € sont demandés.', 'money'],
    ['Vous devrez acheter votre matériel avant de commencer.', 'money'],
    ['Merci de nous envoyer votre RIB avec votre CV.', 'bank'],
    ['Please send your bank details.', 'bank'],
    ['Contactez-nous uniquement sur WhatsApp.', 'messaging'],
    ['Embauche immédiate, sans entretien.', 'no-interview'],
    ['Places limitées, répondez vite !', 'pressure'],
    ['De l’argent facile depuis chez vous.', 'easy-money'],
    ['Écrivez à recrutement.express@gmail.com', 'free-mail'],
  ])('« %s »', (notes, id) => {
    expect(ids(ad(notes))).toContain(id);
  });

  it.each([
    'Aucuns frais de dossier. Entretien en visio puis sur site.',
    'Nous ne demandons jamais de payer votre formation.',
    'Frais d’inscription pris en charge par l’entreprise.',
    'Vous développerez l’envoi des messages WhatsApp de nos clients.',
    'Vous gérez les paiements par IBAN et carte bancaire.',
    'Vous gagnez rapidement en autonomie. Contact : recrutement@orange.com',
    'Stage de six mois, prise de poste dès que possible.',
  ])('laisse tranquille « %s »', (notes) => {
    expect(ids(ad(notes))).toEqual([]);
  });

  it('lit aussi l’adresse du contact', () => {
    expect(ids(ad('', { contactEmail: 'rh.martin@yahoo.fr' }))).toEqual(['free-mail']);
  });
});

describe('ce que votre suivi sait déjà', () => {
  const app = makeApp({ company: 'Fluvio', position: 'Stage Data', createdAt: '2026-05-30T10:00:00.000Z' });

  it('signale le même poste vu des semaines plus tôt', () => {
    const earlier = makeApp({ company: 'FLUVIO', position: 'stage data', createdAt: '2026-04-01T10:00:00.000Z' });
    expect(cautionSignals(app, [app, earlier], [], TODAY, PIPELINE)[0]).toMatchObject({ id: 'reposted', text: { args: [59] } });
    expect(ids(app, [{ ...earlier, createdAt: '2026-05-25T10:00:00.000Z' }])).toEqual([]);
  });

  it('signale une entreprise qui n’a jamais répondu, pas une candidature récente', () => {
    const silent = makeApp({ company: 'Fluvio', position: 'Autre', status: 'applied', appliedAt: '2026-03-01' });
    expect(ids(app, [silent])).toEqual(['silent']);
    expect(ids(app, [{ ...silent, appliedAt: '2026-05-20' }])).toEqual([]);
  });

  it('se tait si l’entreprise a déjà répondu une fois', () => {
    const silent = makeApp({ company: 'Fluvio', status: 'applied', appliedAt: '2026-03-01' });
    const refused = makeApp({ company: 'Fluvio', status: 'rejected', appliedAt: '2026-02-01' });
    const answer = makeEvent({ applicationId: refused.id, type: 'status_change', fromStatus: 'applied', toStatus: 'rejected', date: '2026-02-10' });
    expect(ids(app, [silent, refused], [answer])).toEqual([]);
  });
});

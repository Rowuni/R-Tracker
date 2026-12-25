import { beforeEach, describe, expect, it } from 'vitest';
import { contactInputSchema } from '../../shared/schema';
import { openDatabase } from '../db';
import type { Notification } from '../notify';
import { createServices } from '.';
import { createNotifier } from './notifier';

let now: Date;
let sent: Notification[];

function setup({ supported = true } = {}) {
  const services = createServices({ db: openDatabase(':memory:'), now: () => now });
  const notifier = createNotifier({
    services,
    url: 'http://localhost:18742',
    supported,
    send: async (n) => {
      sent.push(n);
      return true;
    },
  });
  return { services, notifier };
}

function seed(services: ReturnType<typeof setup>['services']) {
  const sentColumn = services.pipeline.list().find((c) => c.phase === 'sent')!;
  services.applications.create({ company: 'Relancia', status: sentColumn.id, appliedAt: '2026-11-01' });
  const app = services.applications.create({ company: 'Entretenia', position: 'Data analyst' });
  services.applications.addEvent(app.id, { type: 'interview', date: '2026-12-09T14:00', title: 'Entretien RH', description: '' });
}

beforeEach(() => {
  now = new Date(2026, 11, 9, 7, 0);
  sent = [];
});

describe('notifications', () => {
  it('envoie un récapitulatif une fois par jour, à partir de l’heure choisie', async () => {
    const { services, notifier } = setup();
    seed(services);
    await notifier.tick();
    expect(sent).toEqual([]);

    now = new Date(2026, 11, 9, 9, 5);
    await notifier.tick();
    await notifier.tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.title).toBe('R-Tracker : votre journée');
    expect(sent[0]!.body).toBe('Entretien à 14:00 : Entretenia\n1 action à faire : Relancia');
    expect(sent[0]!.url).toBe('http://localhost:18742');

    now = new Date(2026, 11, 10, 9, 0);
    await notifier.tick();
    expect(sent).toHaveLength(2);
  });

  it('rappelle les contacts dont il faut prendre des nouvelles, sauf pendant une pause', async () => {
    const { services, notifier } = setup();
    const contact = (name: string, nextContactAt: string) => services.contacts.create(contactInputSchema.parse({ name, nextContactAt }));
    contact('Zoé', '2026-12-09');
    contact('Inès', '2026-12-20');
    now = new Date(2026, 11, 9, 10, 0);
    await notifier.tick();
    expect(sent.map((n) => n.body)).toEqual(['Prendre des nouvelles de Zoé']);

    services.settings.set({ ...services.settings.get(), pauses: [{ from: '2026-12-10', resumeOn: '2026-12-20' }] });
    now = new Date(2026, 11, 10, 10, 0);
    await notifier.tick();
    expect(sent).toHaveLength(1);
    now = new Date(2026, 11, 20, 10, 0);
    await notifier.tick();
    expect(sent[1]!.body).toBe('Prendre des nouvelles de 2 contacts');
  });

  it('ne dit rien les jours sans rien à signaler', async () => {
    const { notifier } = setup();
    now = new Date(2026, 11, 9, 10, 0);
    await notifier.tick();
    expect(sent).toEqual([]);
  });

  it('prévient une heure avant un entretien, une seule fois', async () => {
    const { services, notifier } = setup();
    seed(services);
    services.settings.setLocal('notificationState', { summaryDay: '2026-12-09', day: '2026-12-09', sent: [] });
    now = new Date(2026, 11, 9, 12, 59);
    await notifier.tick();
    expect(sent).toEqual([]);

    now = new Date(2026, 11, 9, 13, 10);
    await notifier.tick();
    await notifier.tick();
    expect(sent.map((n) => [n.title, n.body])).toEqual([['Entretien à 14:00', 'Entretenia · Data analyst · Entretien RH']]);
  });

  it('se règle : heure, rappel avant entretien, désactivation', async () => {
    const { services, notifier } = setup();
    seed(services);
    notifier.configure({ hour: 11, beforeInterview: false });
    now = new Date(2026, 11, 9, 13, 30);
    await notifier.tick();
    expect(sent).toHaveLength(1);

    notifier.configure({ enabled: false });
    now = new Date(2026, 11, 10, 11, 0);
    await notifier.tick();
    expect(sent).toHaveLength(1);
    expect(notifier.status()).toMatchObject({ enabled: false, hour: 11, beforeInterview: false, supported: true });
  });

  it('pas de récapitulatif du matin en fin de soirée', async () => {
    const { services, notifier } = setup();
    seed(services);
    now = new Date(2026, 11, 9, 22, 0);
    await notifier.tick();
    expect(sent).toEqual([]);
  });

  it('écrit dans la langue de l’application', async () => {
    const { services, notifier } = setup();
    seed(services);
    services.settings.set({ language: 'en' });
    now = new Date(2026, 11, 9, 9, 0);
    await notifier.tick();
    expect(sent[0]).toMatchObject({ title: 'R-Tracker: your day', body: 'Interview at 2:00 pm: Entretenia\n1 thing to do: Relancia' });
  });

  it('se tait quand le système ne sait pas notifier, ou avec les données d’exemple', async () => {
    const unsupported = setup({ supported: false });
    seed(unsupported.services);
    now = new Date(2026, 11, 9, 9, 0);
    await unsupported.notifier.tick();
    expect(await unsupported.notifier.test()).toBe(false);

    const sample = setup();
    seed(sample.services);
    sample.services.settings.setSampleData(true);
    await sample.notifier.tick();
    expect(sent).toEqual([]);
    expect(await sample.notifier.test()).toBe(true);
  });
});

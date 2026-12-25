import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLIENT_HEADER } from '../shared/http';
import { contactInputSchema } from '../shared/schema';
import type { Application, Backup, Contact, Debrief } from '../shared/schema';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createDesktop, inertDesktop } from './desktop';
import { createServices } from './services';

const NOW = new Date(2026, 10, 12, 9, 30);

let app: ReturnType<typeof createApp>;
let api: ReturnType<typeof apiClient>;
let acme: Application;

const read = async <T>(path: string): Promise<T> => (await api.get(path).expect(200)).body.data as T;
const add = async <T>(path: string, body: object): Promise<T> => (await api.post(path).send(body).expect(201)).body.data as T;
const application = (id: string) => read<Application & { events: { type: string }[] }>(`/api/applications/${id}`);

beforeEach(async () => {
  app = createApp({ db: openDatabase(':memory:'), now: () => NOW });
  api = apiClient(app);
  acme = await add<Application>('/api/applications', { company: 'Acme', position: 'Data', status: 'applied', contactName: 'Zoé Martin', contactEmail: 'zoe@acme.example' });
});

describe('API carnet d’entretien', () => {
  const debrief = { kind: 'interview', date: '2026-11-12T09:00', questions: 'Pourquoi nous ?\nUn échec ?', salary: '1 400 €', feeling: 4, notes: 'Bon contact', answerBy: '2026-11-20' };
  const create = (body: object = debrief) => add<Debrief>('/api/debriefs', { applicationId: acme.id, ...body });

  it('note l’entretien, fait avancer la candidature et pose le rappel de la réponse promise', async () => {
    const created = await create();
    expect(created).toMatchObject({ ...debrief, applicationId: acme.id });
    expect(await read('/api/debriefs')).toEqual([{ ...created, company: 'Acme', position: 'Data' }]);

    const after = await application(acme.id);
    expect(after).toMatchObject({ status: 'interview', nextActionAt: '2026-11-20', nextAction: 'Réponse promise par l’entreprise' });
    expect(after.events.filter((e) => e.type === 'interview')).toHaveLength(1);
  });

  it('ne double pas un entretien déjà planifié ce jour-là', async () => {
    await api.post(`/api/applications/${acme.id}/events`).send({ type: 'interview', date: '2026-11-12T14:00' }).expect(201);
    await create();
    expect((await application(acme.id)).events.filter((e) => e.type === 'interview')).toHaveLength(1);
  });

  it('suit la date promise quand on la change ou l’efface', async () => {
    const { id } = await create();
    await api.put(`/api/debriefs/${id}`).send({ ...debrief, answerBy: '2026-11-25' }).expect(200);
    expect((await application(acme.id)).nextActionAt).toBe('2026-11-25');
    await api.put(`/api/debriefs/${id}`).send({ ...debrief, answerBy: null }).expect(200);
    expect(await application(acme.id)).toMatchObject({ nextActionAt: null, nextAction: '' });
  });

  it('n’efface pas une autre action prévue entre-temps', async () => {
    const { id } = await create();
    await api.patch(`/api/applications/${acme.id}`).send({ nextAction: 'Envoyer le portfolio' }).expect(200);
    await api.delete(`/api/debriefs/${id}`).expect(200);
    expect(await application(acme.id)).toMatchObject({ nextActionAt: '2026-11-20', nextAction: 'Envoyer le portfolio' });
    expect(await read('/api/debriefs')).toEqual([]);
  });

  it('refuse les saisies invalides et les notes inconnues', async () => {
    await api.post('/api/debriefs').send({ applicationId: acme.id, ...debrief, feeling: 6 }).expect(400);
    await api.post('/api/debriefs').send({ applicationId: 'inconnue', ...debrief }).expect(404);
    await api.put('/api/debriefs/inconnue').send(debrief).expect(404);
    await api.delete('/api/debriefs/inconnue').expect(404);
  });

  it('disparaît avec sa candidature', async () => {
    await create();
    await api.delete(`/api/applications/${acme.id}`).expect(200);
    expect(await read('/api/debriefs')).toEqual([]);
  });
});

describe('API contacts', () => {
  it('relie une personne à plusieurs candidatures, sans garder de lien vers une candidature supprimée', async () => {
    const second = await add<Application>('/api/applications', { company: 'Borealis' });
    const contact = await add<Contact>('/api/contacts', { name: 'Zoé Martin', applicationIds: [acme.id, second.id, 'inconnue'], nextContactAt: '2026-12-01' });
    expect((await read<Contact[]>('/api/contacts'))[0]!.applicationIds.toSorted()).toEqual([acme.id, second.id].toSorted());

    await api.delete(`/api/applications/${second.id}`).expect(200);
    expect((await read<Contact[]>('/api/contacts'))[0]).toMatchObject({ applicationIds: [acme.id], nextContactAt: '2026-12-01' });

    await api.put(`/api/contacts/${contact.id}`).send({ name: 'Zoé M.', role: 'RH' }).expect(200);
    expect(await read('/api/contacts')).toEqual([expect.objectContaining({ name: 'Zoé M.', role: 'RH', applicationIds: [], nextContactAt: null })]);
    await api.delete(`/api/contacts/${contact.id}`).expect(200);
    expect(await read('/api/contacts')).toEqual([]);
  });

  it('refuse un nom vide, une adresse invalide ou un contact inconnu', async () => {
    await api.post('/api/contacts').send({ name: ' ' }).expect(400);
    await api.post('/api/contacts').send({ name: 'Zoé', email: 'zoe' }).expect(400);
    await api.post('/api/contacts').send({ name: 'Zoé', link: 'javascript:alert(1)' }).expect(400);
    await api.put('/api/contacts/inconnu').send({ name: 'Zoé' }).expect(404);
    await api.delete('/api/contacts/inconnu').expect(404);
  });

  it('reprend une seule fois les contacts déjà saisis sur les fiches', async () => {
    const second = await add<Application>('/api/applications', { company: 'ACME', position: 'Autre', contactName: 'zoe martin' });
    expect((await api.post('/api/contacts/import').expect(200)).body.data).toEqual({ created: 1 });
    const [contact] = await read<Contact[]>('/api/contacts');
    expect(contact).toMatchObject({ email: 'zoe@acme.example' });
    expect(contact!.applicationIds.toSorted()).toEqual([acme.id, second.id].toSorted());
    expect((await api.post('/api/contacts/import').expect(200)).body.data).toEqual({ created: 0 });
  });
});

describe('API réponses toutes prêtes', () => {
  it('garde l’ordre d’ajout, et l’extension peut les lire mais pas les changer', async () => {
    const first = await add<{ id: string }>('/api/answers', { label: 'Disponibilité', text: 'Dès le 1er mars.' });
    await add('/api/answers', { label: 'Présentation', text: 'Étudiant en master.' });
    await api.put(`/api/answers/${first.id}`).send({ label: 'Disponibilité', text: 'Dès avril.' }).expect(200);

    const code = (await read<{ pairingCode: string }>('/api/system/extension')).pairingCode;
    const extension = (method: 'get' | 'post' | 'delete', header = code) =>
      request(app)[method]('/api/extension/answers').set('Origin', 'chrome-extension://abc').set(CLIENT_HEADER, header);
    expect((await extension('get').expect(200)).body.data.answers.map((a: { text: string }) => a.text)).toEqual(['Dès avril.', 'Étudiant en master.']);
    await extension('get', 'autre').expect(401);
    await extension('post').expect(403);

    await api.delete(`/api/answers/${first.id}`).expect(200);
    await api.delete(`/api/answers/${first.id}`).expect(404);
    await api.put(`/api/answers/${first.id}`).send({ label: 'a', text: 'b' }).expect(404);
    await api.post('/api/answers').send({ label: '', text: 'b' }).expect(400);
  });

  it('s’arrête à cent', async () => {
    const services = createServices({ db: openDatabase(':memory:') });
    for (let i = 0; i < 100; i += 1) services.answers.create({ label: `n${i}`, text: 'x' });
    expect(() => services.answers.create({ label: 'trop', text: 'x' })).toThrow(/100 réponses maximum/);
  });
});

describe('sauvegarde du carnet', () => {
  const fill = async () => {
    await add('/api/debriefs', { applicationId: acme.id, kind: 'call', date: '2026-11-12', notes: 'Rappel lundi' });
    await add('/api/contacts', { name: 'Zoé', applicationIds: [acme.id] });
    await add('/api/answers', { label: 'Lien', text: 'https://exemple.example' });
    await api.put('/api/settings').send({ pauses: [{ from: '2026-11-01', resumeOn: '2026-11-08' }] }).expect(200);
  };
  const notebook = async () => Promise.all(['debriefs', 'contacts', 'answers'].map((path) => read<unknown[]>(`/api/${path}`)));

  it('revient à l’identique, liens et pauses compris', async () => {
    await fill();
    const before = await notebook();
    const backup = await read<Backup>('/api/backup');
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    expect((await notebook()).map((l) => l.length)).toEqual([0, 0, 1]);

    await api.post('/api/backup/restore').send(backup).expect(200);
    expect(await notebook()).toEqual(before);
    expect(await read('/api/settings')).toMatchObject({ pauses: [{ from: '2026-11-01', resumeOn: '2026-11-08' }] });
  });

  it('une sauvegarde plus ancienne garde les contacts, les réponses et les notes d’ici', async () => {
    await fill();
    const { debriefs: _d, contacts: _c, answers: _a, ...old } = await read<Backup>('/api/backup');
    await api.post('/api/backup/restore').send(old).expect(200);
    const [debriefs, contacts, answers] = await notebook();
    expect(debriefs).toEqual([expect.objectContaining({ applicationId: acme.id, notes: 'Rappel lundi' })]);
    expect(contacts).toEqual([expect.objectContaining({ name: 'Zoé', applicationIds: [acme.id] })]);
    expect(answers).toHaveLength(1);
  });

  it('les exemples ne remplacent jamais un contact ou une réponse, et s’effacent sans emporter ce qu’on a écrit', async () => {
    await api.delete(`/api/applications/${acme.id}`).expect(200);
    const contact = await add<Contact>('/api/contacts', { name: 'Zoé' });
    await api.post('/api/backup/sample').expect(400);
    await api.delete(`/api/contacts/${contact.id}`).expect(200);

    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    services.backup.loadSample(demoBackup(NOW));
    const mine = contactInputSchema.parse({ name: 'Zoé', applicationIds: [services.applications.list()[0]!.id] });
    services.contacts.create(mine);
    services.answers.create({ label: 'Lien', text: 'https://exemple.example' });
    services.backup.clearSample();
    expect(services.contacts.list()).toEqual([expect.objectContaining({ name: 'Zoé', applicationIds: [] })]);
    expect(services.answers.list().map((a) => a.label)).toEqual(['Lien']);
    expect(services.debriefs.list()).toEqual([]);
  });
});

describe('raccourci d’appel', () => {
  it('s’applique au démarrage, se coupe, et signale un raccourci déjà pris', () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    const inert = inertDesktop(services);
    const asked: boolean[] = [];
    const desktop = createDesktop({
      services, dataFile: ':memory:', backupDir: null, url: '', packaged: false, send: async () => false, notificationsSupported: false,
      autostart: { available: false, enabled: () => false, set: () => undefined, refresh: () => undefined },
      suggestions: () => [], openFolder: () => undefined, updates: inert.updates, windowed: true,
      callShortcut: { set: (enabled) => { asked.push(enabled); return !enabled; } },
    });
    desktop.start()();
    expect(desktop.status().callShortcut).toEqual({ available: true, enabled: true, busy: true });
    desktop.setCallShortcut(false);
    expect(desktop.status().callShortcut).toEqual({ available: true, enabled: false, busy: false });
    expect(asked).toEqual([true, false]);
    expect(() => inert.setCallShortcut(true)).toThrow(/application installée/);
  });
});

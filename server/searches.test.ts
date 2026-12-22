import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../shared/profile';
import { backupSchema, type Application, type Backup } from '../shared/schema';
import { DEFAULT_SEARCH_ID, type SearchesState } from '../shared/searches';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase } from './db';
import { createServices } from './services';

const NOW = new Date(2026, 11, 9, 10, 0);
type Api = ReturnType<typeof apiClient>;

let api: Api;
beforeEach(() => {
  api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
});

async function state(): Promise<SearchesState> {
  return (await api.get('/api/searches').expect(200)).body.data as SearchesState;
}
async function create(name: string, copyProfile?: boolean): Promise<SearchesState> {
  return (await api.post('/api/searches').send({ name, copyProfile }).expect(201)).body.data as SearchesState;
}
async function activate(id: string): Promise<void> {
  await api.post(`/api/searches/${id}/activate`).expect(200);
}
async function addApp(body: Record<string, unknown>): Promise<Application> {
  return (await api.post('/api/applications').send(body).expect(201)).body.data as Application;
}
async function companies(): Promise<string[]> {
  const apps = (await api.get('/api/applications').expect(200)).body.data as Application[];
  return apps.map((a) => a.company).sort();
}
function idOf(s: SearchesState, name: string): string {
  const found = s.searches.find((x) => x.name === name);
  if (!found) throw new Error(`Recherche introuvable : ${name}`);
  return found.id;
}

describe('plusieurs recherches', () => {
  it('commence avec une seule recherche, ouverte', async () => {
    const s = await state();
    expect(s.active).toBe(DEFAULT_SEARCH_ID);
    expect(s.searches).toEqual([
      { id: DEFAULT_SEARCH_ID, name: 'Ma recherche', createdAt: expect.any(String), archivedAt: null, applications: 0 },
    ]);
  });

  it('ouvre une nouvelle recherche vide, sans perdre les candidatures de la précédente', async () => {
    await addApp({ company: 'Acme', status: 'applied' });
    const created = await create('CDI 2027');
    const cdi = idOf(created, 'CDI 2027');
    expect(created.active).toBe(cdi);
    expect(await companies()).toEqual([]);

    await addApp({ company: 'Basalte', status: 'idea' });
    expect(await companies()).toEqual(['Basalte']);
    expect((await api.get('/api/events').expect(200)).body.data).toHaveLength(1);

    await activate(DEFAULT_SEARCH_ID);
    expect(await companies()).toEqual(['Acme']);
    const counts = Object.fromEntries((await state()).searches.map((x) => [x.name, x.applications]));
    expect(counts).toEqual({ 'Ma recherche': 1, 'CDI 2027': 1 });
  });

  it('cherche les doublons dans la recherche ouverte seulement', async () => {
    await addApp({ company: 'Acme', position: 'Data', status: 'applied' });
    await create('CDI 2027');
    const res = await api.post('/api/applications/bulk').send({ applications: [{ company: 'Acme', position: 'Data' }] }).expect(201);
    expect(res.body.data).toEqual({ created: 1, skipped: 0 });
  });

  it('garde un profil de recherche par recherche', async () => {
    const profile = { ...DEFAULT_PROFILE, roles: ['Data engineer'] };
    await api.put('/api/profile').send(profile).expect(200);
    await create('Copie');
    expect((await api.get('/api/profile').expect(200)).body.data.roles).toEqual(['Data engineer']);
    await api.put('/api/profile').send({ ...profile, roles: ['Développeur'] }).expect(200);

    await create('Vierge', false);
    expect((await api.get('/api/profile').expect(200)).body.data).toEqual(DEFAULT_PROFILE);

    await activate(DEFAULT_SEARCH_ID);
    expect((await api.get('/api/profile').expect(200)).body.data.roles).toEqual(['Data engineer']);
  });

  it('renomme une recherche et refuse un nom vide ou déjà pris', async () => {
    await create('CDI 2027');
    await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ name: 'Stage M2 2026' }).expect(200);
    expect((await state()).searches.map((x) => x.name).sort()).toEqual(['CDI 2027', 'Stage M2 2026']);
    await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ name: '  ' }).expect(400);
    await api.post('/api/searches').send({ name: 'cdi 2027' }).expect(400);
    await api.patch('/api/searches/inconnue').send({ name: 'X' }).expect(404);
  });

  it('archive une recherche terminée, la laisse consultable et la rouvre', async () => {
    await addApp({ company: 'Acme', status: 'applied' });
    await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ archived: true }).expect(400);

    const cdi = idOf(await create('CDI 2027'), 'CDI 2027');
    await activate(DEFAULT_SEARCH_ID);
    const archived = (await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ archived: true }).expect(200)).body.data as SearchesState;
    expect(archived.active).toBe(cdi);
    expect(archived.searches.map((x) => x.id)).toEqual([cdi, DEFAULT_SEARCH_ID]);
    expect(archived.searches[1].archivedAt).toBe(NOW.toISOString());

    await activate(DEFAULT_SEARCH_ID);
    expect(await companies()).toEqual(['Acme']);
    await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ archived: false }).expect(200);
    expect((await state()).searches.every((x) => x.archivedAt === null)).toBe(true);
  });

  it('supprime une recherche et ses candidatures, après confirmation, jamais la dernière', async () => {
    await addApp({ company: 'Acme', status: 'applied' });
    await api.delete(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ confirm: 'SUPPRIMER' }).expect(400);
    const cdi = idOf(await create('CDI 2027'), 'CDI 2027');
    await activate(DEFAULT_SEARCH_ID);
    await api.delete(`/api/searches/${DEFAULT_SEARCH_ID}`).send({}).expect(400);
    const after = (await api.delete(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ confirm: 'SUPPRIMER' }).expect(200)).body.data as SearchesState;
    expect(after.active).toBe(cdi);
    expect(after.searches.map((x) => x.id)).toEqual([cdi]);
    const backup = (await api.get('/api/backup').expect(200)).body.data as Backup;
    expect(backup.applications).toEqual([]);
    expect(backup.events).toEqual([]);
  });

  it('sauvegarde et restaure toutes les recherches', async () => {
    await api.put('/api/profile').send({ ...DEFAULT_PROFILE, roles: ['Data'] }).expect(200);
    await addApp({ company: 'Acme', status: 'applied' });
    const cdi = idOf(await create('CDI 2027', false), 'CDI 2027');
    await addApp({ company: 'Basalte', status: 'idea' });
    await api.patch(`/api/searches/${DEFAULT_SEARCH_ID}`).send({ archived: true }).expect(200);
    const backup = (await api.get('/api/backup').expect(200)).body.data as Backup;
    expect(backup.applications.map((a) => [a.company, a.searchId]).sort()).toEqual([['Acme', DEFAULT_SEARCH_ID], ['Basalte', cdi]]);
    expect(backup.events).toHaveLength(2);
    expect(backup.activeSearch).toBe(cdi);

    const other = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
    await other.post('/api/backup/restore').send(backup).expect(200);
    const restored = (await other.get('/api/searches').expect(200)).body.data as SearchesState;
    expect(restored).toEqual((await state()));
    await other.post(`/api/searches/${DEFAULT_SEARCH_ID}/activate`).expect(200);
    expect((await other.get('/api/profile').expect(200)).body.data.roles).toEqual(['Data']);
  });

  it('restaure une ancienne sauvegarde dans une seule recherche', async () => {
    await create('CDI 2027');
    const old: Backup = {
      version: 1,
      exportedAt: NOW.toISOString(),
      applications: [],
      events: [],
      profile: { ...DEFAULT_PROFILE, roles: ['Ancien'] },
    };
    await api.post('/api/backup/restore').send(old).expect(200);
    const s = await state();
    expect(s.active).toBe(DEFAULT_SEARCH_ID);
    expect(s.searches.map((x) => x.name)).toEqual(['Ma recherche']);
    expect((await api.get('/api/profile').expect(200)).body.data.roles).toEqual(['Ancien']);
  });

  it('ne mélange jamais données d’exemple et recherches', async () => {
    await create('CDI 2027');
    await api.post('/api/backup/sample').expect(400);
    await api.delete(`/api/searches/${idOf(await state(), 'CDI 2027')}`).send({ confirm: 'SUPPRIMER' }).expect(200);
    await api.post('/api/backup/sample').expect(200);
    await api.post('/api/searches').send({ name: 'CDI 2027' }).expect(400);
  });

  it('refuse d’ouvrir une recherche inconnue', async () => {
    await api.post('/api/searches/inconnue/activate').expect(404);
  });
});

describe('migration vers les recherches', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stage-searches-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('range les candidatures et le profil existants dans une première recherche', () => {
    const file = join(dir, 'suivi.db');
    const old = openDatabase(file);
    const profile = JSON.stringify({ ...DEFAULT_PROFILE, roles: ['Data'] });
    old.exec(`DROP TABLE searches; DROP INDEX idx_applications_search; ALTER TABLE applications DROP COLUMN search_id;
      PRAGMA user_version = 5;
      INSERT INTO applications (id, company, status, created_at, updated_at) VALUES ('a1', 'Acme', 'applied', 'x', 'x');`);
    old.prepare("INSERT INTO settings VALUES ('searchProfile', ?)").run(profile);
    old.close();

    const db = openDatabase(file);
    expect(db.prepare('SELECT id, name FROM searches').all()).toEqual([{ id: 'default', name: 'Ma recherche' }]);
    expect(db.prepare('SELECT search_id FROM applications').all()).toEqual([{ search_id: 'default' }]);
    const stored = db.prepare('SELECT profile FROM searches').get() as { profile: string };
    expect(JSON.parse(stored.profile).roles).toEqual(['Data']);
    expect(db.prepare("SELECT count(*) AS n FROM settings WHERE key = 'searchProfile'").get()).toEqual({ n: 0 });
    db.close();
  });
});

describe('profil enregistré par la 3.0.0', () => {
  const { contracts: _contracts, city: _city, transports: _transports, maxTravelMinutes: _max, ...rest } = DEFAULT_PROFILE;
  const legacy = { ...rest, contract: 'permanent', locations: ['Lyon'], roles: ['Data'], topics: ['SQL'], weights: { roles: 3, topics: 2, locations: 2 } };

  it('se relit dans la base sans revenir au profil vide', () => {
    const db = openDatabase(':memory:');
    const services = createServices({ db, now: () => NOW });
    db.prepare('UPDATE searches SET profile = ?').run(JSON.stringify(legacy));
    expect(services.profile.get()).toMatchObject({ contracts: ['permanent'], city: 'Lyon', roles: ['Data'], weights: { city: 3 } });
  });

  it('se restaure depuis une sauvegarde', () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    const full = { ...legacy, weights: { ...DEFAULT_PROFILE.weights, city: undefined, locations: 2 } };
    const exported = services.backup.export();
    const search = { id: 'default', name: 'A', createdAt: 'x', archivedAt: null };
    services.backup.restore(backupSchema.parse({ ...exported, searches: [{ ...search, profile: full }, { ...search, id: 'b' }] }));
    expect(services.profile.get()).toMatchObject({ contracts: ['permanent'], city: 'Lyon', weights: { city: 3 } });
  });
});

describe('recherche fixée pour une recherche lancée par l’application', () => {
  it('range les offres dans la recherche de départ, même si l’utilisateur en ouvre une autre', async () => {
    const db = openDatabase(':memory:');
    const ui = createServices({ db, now: () => NOW });
    const pinned = createServices({ db, now: () => NOW, searchId: DEFAULT_SEARCH_ID });
    ui.profile.set({ ...DEFAULT_PROFILE, roles: ['Data'] });
    ui.searches.create({ name: 'CDI 2027', copyProfile: false });

    pinned.applications.create({ company: 'Acme', status: 'to_sort' });
    expect(pinned.profile.get().roles).toEqual(['Data']);
    expect(ui.applications.list()).toEqual([]);
    ui.searches.activate(DEFAULT_SEARCH_ID);
    expect(ui.applications.list().map((a) => a.company)).toEqual(['Acme']);
  });

  it('revient à la recherche ouverte si la recherche fixée a disparu', () => {
    const db = openDatabase(':memory:');
    const services = createServices({ db, now: () => NOW, searchId: 'supprimée' });
    services.applications.create({ company: 'Acme', status: 'to_sort' });
    expect(services.applications.list()).toHaveLength(1);
  });
});

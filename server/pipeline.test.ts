import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, LEGACY_COLUMNS, type PipelineColumn } from '../shared/pipeline';
import { DEFAULT_PROFILE } from '../shared/profile';
import { DEFAULT_SETTINGS, type Application, type ApplicationEvent, type Backup } from '../shared/schema';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase, transaction } from './db';

const NOW = new Date(2026, 10, 12, 9, 30);
type Api = ReturnType<typeof apiClient>;

let api: Api;
beforeEach(() => {
  api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
});

const NEW_COLUMN = { label: 'Étude de cas', tone: 'lime', phase: 'responded' };

async function columns(): Promise<PipelineColumn[]> {
  return (await api.get('/api/pipeline/columns').expect(200)).body.data as PipelineColumn[];
}
async function visibleIds(): Promise<string[]> {
  return (await columns()).filter((c) => !c.archived).map((c) => c.id);
}
async function addColumn(body: Record<string, unknown> = NEW_COLUMN): Promise<PipelineColumn> {
  return (await api.post('/api/pipeline/columns').send(body).expect(201)).body.data as PipelineColumn;
}
async function addApp(body: Record<string, unknown>): Promise<Application> {
  return (await api.post('/api/applications').send(body).expect(201)).body.data as Application;
}

describe('colonnes du pipeline', () => {
  it('fournit les colonnes d’origine', async () => {
    expect(await columns()).toEqual(DEFAULT_COLUMNS);
  });

  it('insère une colonne à la suite de sa phase, ou après celle demandée', async () => {
    const column = await addColumn();
    expect((await visibleIds()).indexOf(column.id)).toBe(4);
    const first = await addColumn({ ...NEW_COLUMN, label: 'Coup de cœur', phase: 'prospect', afterId: 'to_sort' });
    expect((await visibleIds()).slice(0, 3)).toEqual(['to_sort', first.id, 'idea']);
  });

  it('refuse un nom vide, déjà pris (aux accents près) ou une phase inconnue', async () => {
    await api.post('/api/pipeline/columns').send({ ...NEW_COLUMN, label: ' ' }).expect(400);
    await api.post('/api/pipeline/columns').send({ ...NEW_COLUMN, label: 'postulee' }).expect(400);
    await api.post('/api/pipeline/columns').send({ ...NEW_COLUMN, phase: 'lune' }).expect(400);
  });

  it('accueille des candidatures et applique les règles de sa phase', async () => {
    const column = await addColumn({ ...NEW_COLUMN, label: 'Envoyée par courrier', phase: 'sent' });
    const app = await addApp({ company: 'Acme', status: column.id });
    expect(app.appliedAt).toBe('2026-11-12');
    const moved = await api.post(`/api/applications/${app.id}/events`).send({ type: 'interview', date: '2026-11-20' }).expect(201);
    expect(moved.body.data.application.status).toBe('interview');
  });

  it('refuse un statut qui ne correspond à aucune colonne visible', async () => {
    const res = await api.post('/api/applications').send({ company: 'Acme', status: 'nulle-part' }).expect(400);
    expect(res.body.error.message).toContain('Statut inconnu');
    await api.post('/api/applications/bulk').send({ applications: [{ company: 'A' }, { company: 'B', status: 'x' }] }).expect(400);
    expect((await api.get('/api/applications')).body.data).toEqual([]);
  });

  it('renomme, recolore et change de phase sans laisser une phase vide', async () => {
    const res = await api.patch('/api/pipeline/columns/applied').send({ label: 'Envoyée', tone: 'teal' }).expect(200);
    expect(res.body.data).toMatchObject({ id: 'applied', label: 'Envoyée', tone: 'teal', phase: 'sent' });
    await api.patch('/api/pipeline/columns/applied').send({ phase: 'offer' }).expect(400);
    const extra = await addColumn();
    await api.patch(`/api/pipeline/columns/${extra.id}`).send({ phase: 'interview' }).expect(200);
    await api.patch('/api/pipeline/columns/inconnue').send({ label: 'X' }).expect(404);
  });

  it('réordonne, en exigeant la liste complète', async () => {
    const ids = await visibleIds();
    const swapped = [ids[1], ids[0], ...ids.slice(2)];
    await api.put('/api/pipeline/columns/order').send({ ids: swapped }).expect(200);
    expect(await visibleIds()).toEqual(swapped);
    await api.put('/api/pipeline/columns/order').send({ ids: ids.slice(1) }).expect(400);
    await api.put('/api/pipeline/columns/order').send({ ids: [ids[0], ids[0], ...ids.slice(2)] }).expect(400);
  });

  it('supprime une colonne en déplaçant ses candidatures, historique à l’appui', async () => {
    const column = await addColumn();
    const app = await addApp({ company: 'Acme', status: column.id });
    await api.post(`/api/pipeline/columns/${column.id}/delete`).send({}).expect(400);
    await api.post(`/api/pipeline/columns/${column.id}/delete`).send({ moveTo: column.id }).expect(400);
    const res = await api.post(`/api/pipeline/columns/${column.id}/delete`).send({ moveTo: 'interview' }).expect(200);
    expect(res.body.data).toEqual({ moved: 1 });
    expect(await visibleIds()).not.toContain(column.id);
    expect((await columns()).find((c) => c.id === column.id)?.archived).toBe(true);

    const detail = (await api.get(`/api/applications/${app.id}`)).body.data as Application & { events: ApplicationEvent[] };
    expect(detail.status).toBe('interview');
    expect(detail.events.find((e) => e.type === 'status_change')?.title).toBe('Étude de cas → Entretien');
  });

  it('refuse de supprimer la dernière colonne d’une phase indispensable', async () => {
    const res = await api.post('/api/pipeline/columns/rejected/delete').send({}).expect(400);
    expect(res.body.error.message).toContain('seule colonne');
  });
});

describe('profil de recherche', () => {
  it('se lit, se valide et s’enregistre sans perturber les autres réglages', async () => {
    expect((await api.get('/api/profile').expect(200)).body.data).toEqual(DEFAULT_PROFILE);
    await api.put('/api/profile').send({ ...DEFAULT_PROFILE, offerCount: 500 }).expect(400);
    const profile = { ...DEFAULT_PROFILE, roles: ['Data'] };
    await api.put('/api/profile').send(profile).expect(200);
    expect((await api.get('/api/profile')).body.data).toEqual(profile);
    expect((await api.get('/api/settings')).body.data).toEqual(DEFAULT_SETTINGS);
  });
});

describe('sauvegarde', () => {
  it('restaure colonnes et profil (version 2)', async () => {
    const column = await addColumn();
    await addApp({ company: 'Acme', status: column.id });
    await api.put('/api/profile').send({ ...DEFAULT_PROFILE, roles: ['Data'] });
    const backup = (await api.get('/api/backup')).body.data as Backup;

    const other = apiClient(createApp({ db: openDatabase(':memory:') }));
    await other.post('/api/backup/restore').send(backup).expect(200);
    expect((await other.get('/api/backup')).body.data).toMatchObject({
      columns: backup.columns, profile: backup.profile, applications: backup.applications,
    });
  });

  it('restaure une version 1 avec les colonnes d’origine, même si l’une d’elles avait été supprimée', async () => {
    const app = await addApp({ company: 'Acme', status: 'idea' });
    await api.post('/api/pipeline/columns/idea/delete').send({ moveTo: 'to_sort' }).expect(200);
    await api.post('/api/backup/restore').send({ version: 1, exportedAt: '', applications: [app], events: [] }).expect(200);
    expect(await columns()).toEqual(LEGACY_COLUMNS);
    expect((await api.get(`/api/applications/${app.id}`)).body.data.status).toBe('idea');
  });

  it('refuse une sauvegarde incohérente sans toucher aux données', async () => {
    const app = await addApp({ company: 'Acme' });
    const base = { version: 2, exportedAt: '', applications: [], events: [], columns: DEFAULT_COLUMNS };
    await api.post('/api/backup/restore').send({ ...base, columns: undefined }).expect(400);
    await api.post('/api/backup/restore').send({ ...base, columns: [...DEFAULT_COLUMNS, DEFAULT_COLUMNS[0]] }).expect(400);
    await api.post('/api/backup/restore').send({ ...base, applications: [{ ...app, status: 'fantome' }] }).expect(400);
    expect((await api.get('/api/applications')).body.data).toHaveLength(1);
  });
});

describe('sécurité', () => {
  it('refuse les requêtes émises par un autre site', async () => {
    await api.post('/api/backup/reset').set('Origin', 'https://evil.example').send({ confirm: 'SUPPRIMER' }).expect(403);
    await api.get('/api/applications').set('Origin', 'null').expect(403);
    // npm run dev : le relais de Vite garde l'en-tête Host de la page.
    await api.get('/api/applications').set('Host', 'localhost:5173').set('Origin', 'http://localhost:5173').expect(200);
  });
});

describe('base de données', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('migre une base existante en gardant une copie et les données', () => {
    const file = join(dir, 'suivi.db');
    const fresh = openDatabase(file);
    fresh.exec("DROP TABLE pipeline_columns; PRAGMA user_version = 2; INSERT INTO settings VALUES ('weeklyGoal', '7');");
    fresh.close();

    const db = openDatabase(file);
    expect(db.prepare('SELECT count(*) AS n FROM pipeline_columns').get()).toEqual({ n: DEFAULT_COLUMNS.length });
    expect(db.prepare("SELECT value FROM settings WHERE key = 'weeklyGoal'").get()).toEqual({ value: '7' });
    db.close();
    expect(readdirSync(dir)).toContain('suivi.db.v2.bak');
  });

  it('garde les anciennes colonnes d’une base qui avait des candidatures, et renomme « Rejetée »', () => {
    const file = join(dir, 'suivi.db');
    const old = openDatabase(file);
    old.exec(`DROP TABLE pipeline_columns; PRAGMA user_version = 2;
      INSERT INTO applications (id, company, status, created_at, updated_at) VALUES ('a1', 'Acme', 'withdrawn', 'x', 'x');`);
    old.close();

    const db = openDatabase(file);
    const rows = db.prepare('SELECT id, label FROM pipeline_columns ORDER BY position').all() as { id: string; label: string }[];
    expect(rows.map((r) => r.id)).toEqual(LEGACY_COLUMNS.map((c) => c.id));
    expect(rows.find((r) => r.id === 'rejected')?.label).toBe('Refusée');
    db.close();
  });

  it('ajoute « Abandonnée » à droite d’une base qui ne l’avait pas, sans rétablir une colonne supprimée', () => {
    const file = join(dir, 'suivi.db');
    const rewind = (sql: string) => {
      const db = openDatabase(file);
      const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
      db.exec(`${sql}; PRAGMA user_version = ${version - 1};`);
      db.close();
    };
    rewind("DELETE FROM pipeline_columns WHERE id = 'withdrawn'; INSERT INTO pipeline_columns (id, label, tone, phase, position) VALUES ('c-1', 'Mienne', 'lime', 'responded', 7)");
    let db = openDatabase(file);
    const rows = db.prepare('SELECT id FROM pipeline_columns ORDER BY position').all() as { id: string }[];
    expect(rows.map((r) => r.id).slice(-2)).toEqual(['c-1', 'withdrawn']);
    db.close();

    rewind("UPDATE pipeline_columns SET archived = 1 WHERE id = 'withdrawn'");
    db = openDatabase(file);
    expect(db.prepare("SELECT archived FROM pipeline_columns WHERE id = 'withdrawn'").get()).toEqual({ archived: 1 });
    db.close();
  });

  it('reste utilisable après une transaction refusée (base verrouillée par un autre processus)', () => {
    const file = join(dir, 'suivi.db');
    const db = openDatabase(file);
    db.exec('PRAGMA busy_timeout = 0');
    const other = new DatabaseSync(file);
    other.exec('BEGIN IMMEDIATE');
    expect(() => transaction(db, () => undefined)).toThrow(/locked/);
    other.exec('ROLLBACK');
    other.close();

    const insert = () => {
      db.exec("INSERT INTO settings VALUES ('x', '1')");
      throw new Error('annulée');
    };
    expect(() => transaction(db, insert)).toThrow('annulée');
    expect(db.prepare("SELECT count(*) AS n FROM settings WHERE key = 'x'").get()).toEqual({ n: 0 });
    db.close();
  });
});

describe('candidatures sans réponse', () => {
  it('crée la colonne « Sans réponse » au premier classement, puis la réutilise', async () => {
    const a = await addApp({ company: 'Acme', status: 'applied', appliedAt: '2026-09-01' });
    const b = await addApp({ company: 'Bolt', status: 'applied', appliedAt: '2026-09-02' });
    const first = await api.post('/api/pipeline/no-answer').send({ ids: [a.id] }).expect(200);
    expect(first.body.data).toMatchObject({ moved: 1, column: { id: 'no_answer', phase: 'ghosted' } });
    await api.post('/api/pipeline/no-answer').send({ ids: [b.id] }).expect(200);

    const ids = await visibleIds();
    expect(ids.filter((id) => id === 'no_answer')).toHaveLength(1);
    expect(ids.indexOf('no_answer')).toBeGreaterThan(ids.indexOf('rejected'));
    const moved = (await api.get(`/api/applications/${a.id}`).expect(200)).body.data as Application & { events: ApplicationEvent[] };
    expect(moved.status).toBe('no_answer');
    expect(moved.events.some((e) => e.type === 'status_change' && e.toStatus === 'no_answer')).toBe(true);
  });

  it('réutilise une colonne de cette signification créée par l’utilisateur', async () => {
    const mine = await addColumn({ label: 'Ghosté', tone: 'zinc', phase: 'ghosted' });
    const a = await addApp({ company: 'Acme', status: 'applied' });
    const res = await api.post('/api/pipeline/no-answer').send({ ids: [a.id] }).expect(200);
    expect(res.body.data.column.id).toBe(mine.id);
    expect(await visibleIds()).not.toContain('no_answer');
  });
});

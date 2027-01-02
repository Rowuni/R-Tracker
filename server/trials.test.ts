import { beforeEach, describe, expect, it } from 'vitest';
import { createPipeline } from '../shared/pipeline';
import { backupSchema, type Application } from '../shared/schema';
import { TRIAL_HEADER, TRIAL_KINDS } from '../shared/trials';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase } from './db';
import { trialBackup } from './trial-data';

const NOW = new Date(2026, 10, 12, 9, 30);

describe('données d’essai', () => {
  /** Les deux plus grandes ont leur propre test : les relire en entier prend plusieurs secondes. */
  const HUGE = ['giant', 'colossal'] as const;

  it.each(TRIAL_KINDS.filter((kind) => !HUGE.some((huge) => huge === kind)))('« %s » est une sauvegarde valide, toujours la même', (kind) => {
    const backup = trialBackup(kind, NOW, 'fr');
    expect(backupSchema.safeParse(backup).error).toBeUndefined();
    expect(trialBackup(kind, NOW, 'fr')).toEqual(backup);
    const columns = new Set(backup.columns?.map((c) => c.id));
    expect(backup.applications.every((a) => columns.has(a.status))).toBe(true);
  });

  it.each(HUGE)('« %s » a des entreprises et des colonnes valides', (kind) => {
    const { applications, columns, events, ...others } = trialBackup(kind, NOW, 'fr');
    expect(applications).toHaveLength(kind === 'giant' ? 25_000 : 50_000);
    expect(new Set(applications.map((a) => a.id)).size).toBe(applications.length);
    const known = new Set(columns?.map((c) => c.id));
    expect(applications.every((a) => known.has(a.status))).toBe(true);
    // Un échantillon passe par le vrai schéma.
    const sample = applications.filter((_, i) => i % 500 === 0);
    const ids = new Set(sample.map((a) => a.id));
    expect(backupSchema.safeParse({ ...others, columns, applications: sample, events: events.filter((e) => ids.has(e.applicationId)) }).error).toBeUndefined();
  }, 30_000);

  it('ne laisse aucune réponse dans « silent », et remplit toutes sortes de colonnes dans « columns »', () => {
    const silent = trialBackup('silent', NOW, 'fr');
    expect(silent.applications.some((a) => createPipeline(silent.columns!).phaseOf(a.status) === 'ghosted')).toBe(true);
    const { columns } = trialBackup('columns', NOW, 'fr');
    expect(columns).toHaveLength(18);
    expect(columns!.some((c) => c.archived)).toBe(true);
    expect(columns!.filter((c) => c.phase === 'interview').length).toBeGreaterThan(1);
  });

  it('couvre les cas promis', () => {
    expect(trialBackup('empty', NOW, 'fr').applications).toEqual([]);
    expect(trialBackup('large', NOW, 'fr').applications).toHaveLength(2500);
    const closed = trialBackup('closed', NOW, 'fr');
    const pipeline = createPipeline(closed.columns!);
    expect(closed.applications.every((a) => pipeline.groupOf(a.status) === 'closed')).toBe(true);
    expect(new Set(trialBackup('crowded', NOW, 'fr').applications.map((a) => a.company)).size).toBe(2);
  });
});

describe('API des bases d’essai', () => {
  let api: ReturnType<typeof apiClient>;
  beforeEach(async () => {
    api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
    await api.post('/api/applications').send({ company: 'Vraie' }).expect(201);
  });
  const start = async (kind: string) => (await api.post('/api/trials').send({ kind, language: 'fr' }).expect(201)).body.data as { id: string; applications: number };
  const companies = (body: { data: Application[] }) => body.data.map((a) => a.company);

  it('lit et modifie la base d’essai sans toucher à la vraie', async () => {
    const { id, applications } = await start('interviews');
    expect(applications).toBe(24);
    expect((await api.get('/api/applications').set(TRIAL_HEADER, id).expect(200)).body.data).toHaveLength(24);
    await api.post('/api/applications').set(TRIAL_HEADER, id).send({ company: 'Fausse' }).expect(201);
    await api.post('/api/backup/reset').set(TRIAL_HEADER, id).send({ confirm: 'SUPPRIMER' }).expect(200);
    expect(companies((await api.get('/api/applications')).body)).toEqual(['Vraie']);
  });

  it('une base fermée ou remplacée ne mène jamais à la vraie', async () => {
    const first = await start('demo');
    const second = await start('late');
    await api.post('/api/applications').set(TRIAL_HEADER, first.id).send({ company: 'Perdue' }).expect(410);
    await api.get('/api/applications').set(TRIAL_HEADER, second.id).expect(200);
    await api.delete('/api/trials').expect(200);
    await api.post('/api/applications').set(TRIAL_HEADER, second.id).send({ company: 'Perdue' }).expect(410);
    await api.get('/api/applications').set(TRIAL_HEADER, '').expect(410);
    expect(companies((await api.get('/api/applications')).body)).toEqual(['Vraie']);
  });

  it('n’agit pas hors de la base : sauvegardes, notifications, arrêt', async () => {
    const { id } = await start('demo');
    await api.put('/api/backup/auto').set(TRIAL_HEADER, id).send({ dir: 'C:/ailleurs' }).expect(409);
    await api.post('/api/system/quit').set(TRIAL_HEADER, id).expect(409);
    await api.get('/api/system').set(TRIAL_HEADER, id).expect(200);
    await api.get('/api/inconnue').set(TRIAL_HEADER, id).expect(404);
  });

  it.each(TRIAL_KINDS.filter((kind) => kind !== 'giant' && kind !== 'colossal'))('ouvre « %s »', async (kind) => {
    const { id, applications } = await start(kind);
    expect((await api.get('/api/applications').set(TRIAL_HEADER, id).expect(200)).body.data).toHaveLength(applications);
  });

  it('garde l’essai en cours quand le suivant est refusé', async () => {
    const { id } = await start('interviews');
    await api.post('/api/trials').send({ kind: 'autre', language: 'fr' }).expect(400);
    await api.get('/api/applications').set(TRIAL_HEADER, id).expect(200);
  });

  it('refuse un cas inconnu', async () => {
    await api.post('/api/trials').send({ kind: 'autre', language: 'fr' }).expect(400);
  });
});

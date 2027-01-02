import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Application, type ApplicationEvent, type Backup } from '../shared/schema';
import { apiClient } from '../test/api-client';
import { CLIENT_HEADER } from '../shared/http';
import { createApp } from './app';
import { createAutostart } from './autostart';
import { createDesktop } from './desktop';
import type { RemovalPlan } from './uninstall';
import { createExperimental, tagPrefix } from './services/experimental';
import { createUpdateChecker } from './services/updates';
import { VERSION } from './version';
import { openDatabase } from './db';

const NOW = new Date(2026, 10, 12, 9, 30); // 12/11/2026 09:30 (heure locale)

function setup() {
  const db = openDatabase(':memory:');
  return apiClient(createApp({ db, now: () => NOW }));
}

type Api = ReturnType<typeof setup>;

async function createApp_(api: Api, body: Record<string, unknown>): Promise<Application> {
  const res = await api.post('/api/applications').send(body).expect(201);
  return res.body.data as Application;
}

describe('API candidatures', () => {
  let api: Api;
  beforeEach(() => {
    api = setup();
  });

  it('limite la taille des requêtes, sauf pour l’import et la restauration', async () => {
    const big = 'x'.repeat(1_200_000);
    await api.post('/api/applications').send({ company: 'A', notes: big }).expect(413);
    const res = await api.post('/api/applications/bulk').send({ applications: [{ company: 'A', notes: big }] }).expect(400);
    expect(res.body.error.message).toBe('Données invalides');
  });

  it('répond au health check', async () => {
    const res = await api.get('/api/health').expect(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('crée une candidature avec les valeurs par défaut et un événement de création', async () => {
    const app = await createApp_(api, { company: '  Acme  ', position: 'Stage Data' });
    expect(app).toMatchObject({ company: 'Acme', status: 'idea', interest: 3, tags: [], appliedAt: null });
    expect(app.id).toBeTruthy();

    const detail = await api.get(`/api/applications/${app.id}`).expect(200);
    expect(detail.body.data.events).toHaveLength(1);
    expect(detail.body.data.events[0]).toMatchObject({ type: 'created', toStatus: 'idea' });
  });

  it('renseigne la date de candidature quand on crée directement en Postulée', async () => {
    const app = await createApp_(api, { company: 'Acme', status: 'applied' });
    expect(app.appliedAt).toBe('2026-11-12');
  });

  it('refuse une entrée invalide avec le détail des erreurs', async () => {
    const res = await api
      .post('/api/applications')
      .send({ company: '', url: 'javascript:alert(1)', interest: 9 })
      .expect(400);
    expect(res.body.success).toBe(false);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['company', 'url', 'interest']));
  });

  it('refuse une adresse de contact mal formée à la saisie, et accepte le champ vide', async () => {
    const res = await api.post('/api/applications').send({ company: 'Acme', contactEmail: 'camille chez acme' }).expect(400);
    expect(res.body.error.details).toEqual([{ path: 'contactEmail', message: 'Adresse e-mail invalide' }]);
    const app = await createApp_(api, { company: 'Acme', contactEmail: ' camille@acme.example ' });
    expect(app.contactEmail).toBe('camille@acme.example');
    await api.patch(`/api/applications/${app.id}`).send({ contactEmail: '' }).expect(200);
    await api.patch(`/api/applications/${app.id}`).send({ contactEmail: 'x@' }).expect(400);
    // Importée telle quelle : un tableau ancien ne doit pas perdre ses lignes.
    await api.post('/api/applications/bulk').send({ applications: [{ company: 'B', contactEmail: 'voir notes' }] }).expect(201);
  });

  it('accepte une note par demi-étoile et refuse les autres décimales', async () => {
    const app = await createApp_(api, { company: 'Acme', interest: 3.5 });
    expect(app.interest).toBe(3.5);

    const detail = await api.get(`/api/applications/${app.id}`).expect(200);
    expect(detail.body.data.interest).toBe(3.5);

    await api.patch(`/api/applications/${app.id}`).send({ interest: 4.5 }).expect(200);
    await api.patch(`/api/applications/${app.id}`).send({ interest: 3.3 }).expect(400);
    await api.patch(`/api/applications/${app.id}`).send({ interest: 0.5 }).expect(400);
  });

  it('rejette un JSON mal formé', async () => {
    const res = await api.post('/api/applications').set('Content-Type', 'application/json').send('{oops').expect(400);
    expect(res.body.error.message).toMatch(/JSON/);
  });

  it('met à jour partiellement et trace les changements de statut', async () => {
    const app = await createApp_(api, { company: 'Acme', notes: 'garder' });
    const res = await api.patch(`/api/applications/${app.id}`).send({ status: 'applied' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'applied', appliedAt: '2026-11-12', notes: 'garder' });

    const detail = await api.get(`/api/applications/${app.id}`).expect(200);
    const change = detail.body.data.events.find((e: ApplicationEvent) => e.type === 'status_change');
    expect(change).toMatchObject({ fromStatus: 'idea', toStatus: 'applied', title: 'Idée → Postulée' });
  });

  it('efface le rappel d’une idée reportée quand elle est envoyée, seule ou en lot', async () => {
    const postponed = { status: 'idea', nextActionAt: '2026-12-12', nextAction: 'Reprendre cette idée ?' };
    const one = await createApp_(api, { company: 'Acme', ...postponed });
    const other = await createApp_(api, { company: 'Globex', ...postponed });
    const res = await api.patch(`/api/applications/${one.id}`).send({ status: 'applied' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'applied', nextActionAt: null, nextAction: '' });
    await api.post('/api/applications/bulk-update').send({ ids: [other.id], patch: { status: 'to_apply' } }).expect(200);
    expect((await api.get(`/api/applications/${other.id}`).expect(200)).body.data).toMatchObject({ status: 'to_apply', nextActionAt: null, nextAction: '' });
  });

  it('liste et supprime', async () => {
    const a = await createApp_(api, { company: 'A' });
    await createApp_(api, { company: 'B' });
    expect((await api.get('/api/applications').expect(200)).body.data).toHaveLength(2);
    await api.delete(`/api/applications/${a.id}`).expect(200);
    expect((await api.get('/api/applications').expect(200)).body.data).toHaveLength(1);
  });

  it('retourne 404 pour une candidature inconnue ou une route inconnue', async () => {
    await api.get('/api/applications/inconnue').expect(404);
    await api.patch('/api/applications/inconnue').send({ notes: 'x' }).expect(404);
    await api.delete('/api/applications/inconnue').expect(404);
    await api.get('/api/nope').expect(404);
  });

  it('refuse une requête qui ne vient pas de l’interface (autre site, agent lisant le web)', async () => {
    const stranger = request(createApp({ db: openDatabase(':memory:') }));
    await stranger.get('/api/backup').expect(403);
    await stranger.get('/api/applications').expect(403);
    await stranger.put('/api/assistant/mcp-access').expect(403);
    await stranger.get('/api/health').expect(200);
  });

  it('refuse un programme de la machine qui n’a que l’en-tête, sans jeton', async () => {
    const app = createApp({ db: openDatabase(':memory:') });
    for (const path of ['/api/settings', '/api/backup']) {
      const res = await request(app).get(path).set(CLIENT_HEADER, '1').expect(401);
      expect(res.body.success).toBe(false);
    }
    await request(app).post('/api/backup/reset').set(CLIENT_HEADER, '1').send({ confirm: 'SUPPRIMER' }).expect(401);
    await request(app).get('/api/settings').set(CLIENT_HEADER, app.locals.apiToken as string).expect(200);
  });

  it('n’admet que sa propre origine, pas un autre port de cet ordinateur', async () => {
    await api.get('/api/settings').set('Host', 'localhost:18742').set('Origin', 'http://localhost:18742').expect(200);
    for (const origin of ['http://localhost:3000', 'https://localhost:18742', 'http://127.0.0.1:18742', 'null']) {
      await api.get('/api/settings').set('Host', 'localhost:18742').set('Origin', origin).expect(403);
    }
  });

  it('envoie les en-têtes d’isolation', async () => {
    const { headers } = await api.get('/api/health').expect(200);
    expect(headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['content-security-policy']).toContain("object-src 'none'");
  });

  it('freine les actions répétées en boucle', async () => {
    for (let i = 0; i < 30; i++) await api.post('/api/system/quit').expect(400);
    await api.post('/api/system/quit').expect(429);
    await api.get('/api/system').expect(200);
  });

  it('refuse les requêtes qui ne visent pas localhost (DNS rebinding)', async () => {
    const res = await api.get('/api/applications').set('Host', 'evil.example.com').expect(403);
    expect(res.body.success).toBe(false);
  });
});

describe('API actions groupées', () => {
  let api: Api;
  beforeEach(() => {
    api = setup();
  });

  it('importe en masse en ignorant les doublons', async () => {
    await createApp_(api, { company: 'Acme', position: 'Dev' });
    const res = await api
      .post('/api/applications/bulk')
      .send({
        applications: [
          { company: 'ACME', position: 'dev' },
          { company: 'Globex', status: 'applied', appliedAt: '2026-10-01' },
          { company: 'Globex' },
        ],
      })
      .expect(201);
    expect(res.body.data).toEqual({ created: 1, skipped: 2 });
  });

  it('importe le même poste proposé dans une autre ville', async () => {
    await createApp_(api, { company: 'Acme', position: 'Dev', location: 'Lyon' });
    const res = await api
      .post('/api/applications/bulk')
      .send({ applications: [{ company: 'Acme', position: 'Dev', location: 'Paris' }, { company: 'Acme', position: 'Dev', location: 'Lyon' }] })
      .expect(201);
    expect(res.body.data).toEqual({ created: 1, skipped: 1 });
  });

  it('sans lieu d’un côté, n’écarte à l’import que la même annonce', async () => {
    const url = 'https://acme.example/jobs/1';
    await createApp_(api, { company: 'Acme', position: 'Dev', location: 'Lyon', url });
    const res = await api
      .post('/api/applications/bulk')
      .send({ applications: [{ company: 'Acme', position: 'Dev', url }, { company: 'Acme', position: 'Dev' }] })
      .expect(201);
    expect(res.body.data).toEqual({ created: 1, skipped: 1 });
  });

  it('peut forcer l’import des doublons', async () => {
    await createApp_(api, { company: 'Acme' });
    const res = await api
      .post('/api/applications/bulk')
      .send({ applications: [{ company: 'Acme' }], skipDuplicates: false })
      .expect(201);
    expect(res.body.data).toEqual({ created: 1, skipped: 0 });
  });

  it('change le statut et supprime plusieurs candidatures', async () => {
    const a = await createApp_(api, { company: 'A' });
    const b = await createApp_(api, { company: 'B' });
    const upd = await api
      .post('/api/applications/bulk-update')
      .send({ ids: [a.id, b.id, 'inconnue'], patch: { status: 'rejected' } })
      .expect(200);
    expect(upd.body.data).toEqual({ updated: 2 });

    const del = await api.post('/api/applications/bulk-delete').send({ ids: [a.id, b.id] }).expect(200);
    expect(del.body.data).toEqual({ deleted: 2 });
  });
});

describe('API événements', () => {
  let api: Api;
  beforeEach(() => {
    api = setup();
  });

  it('ajoute un entretien et fait avancer le statut automatiquement', async () => {
    const app = await createApp_(api, { company: 'Acme', status: 'applied' });
    const res = await api
      .post(`/api/applications/${app.id}/events`)
      .send({ type: 'interview', date: '2026-11-20T14:00', description: 'Visio avec le manager' })
      .expect(201);
    expect(res.body.data.event).toMatchObject({ type: 'interview', title: 'Entretien', date: '2026-11-20T14:00' });
    expect(res.body.data.application.status).toBe('interview');

    const all = await api.get('/api/events').expect(200);
    expect(all.body.data[0]).toMatchObject({ type: 'interview', company: 'Acme' });
  });

  it('une relance consignée ne change pas le statut', async () => {
    const applied = await createApp_(api, { company: 'A', status: 'applied' });
    const interview = await createApp_(api, { company: 'B', status: 'interview' });
    const r1 = await api.post(`/api/applications/${applied.id}/events`).send({ type: 'follow_up', date: '2026-11-12' });
    const r2 = await api.post(`/api/applications/${interview.id}/events`).send({ type: 'follow_up', date: '2026-11-12' });
    expect(r1.body.data.application.status).toBe('applied');
    expect(r2.body.data.application.status).toBe('interview');
  });

  it('valide et supprime les événements', async () => {
    const app = await createApp_(api, { company: 'A' });
    await api.post(`/api/applications/${app.id}/events`).send({ type: 'created', date: '2026-11-12' }).expect(400);
    await api.post(`/api/applications/${app.id}/events`).send({ type: 'note', date: '2026-13-45' }).expect(400);
    await api.post('/api/applications/inconnue/events').send({ type: 'note', date: '2026-11-12' }).expect(404);

    const res = await api.post(`/api/applications/${app.id}/events`).send({ type: 'note', date: '2026-11-12' });
    await api.delete(`/api/events/${res.body.data.event.id}`).expect(200);
    await api.delete(`/api/events/${res.body.data.event.id}`).expect(404);
  });
});

describe('API paramètres et sauvegarde', () => {
  let api: Api;
  beforeEach(() => {
    api = setup();
  });

  it('lit et enregistre les paramètres', async () => {
    expect((await api.get('/api/settings').expect(200)).body.data).toEqual(DEFAULT_SETTINGS);
    await api.put('/api/settings').send({ followUpDays: 0, weeklyGoal: 5 }).expect(400);
    const res = await api.put('/api/settings').send({ followUpDays: 14, weeklyGoal: 8 }).expect(200);
    expect(res.body.data).toEqual({ ...DEFAULT_SETTINGS, followUpDays: 14, weeklyGoal: 8 });
    const triage = await api.put('/api/settings').send({ weeklyTriageGoal: 40, language: 'en' }).expect(200);
    expect(triage.body.data).toEqual({ ...DEFAULT_SETTINGS, followUpDays: 14, weeklyGoal: 8, weeklyTriageGoal: 40, language: 'en' });
  });

  it('la progression réunit toutes les recherches', async () => {
    await createApp_(api, { company: 'Acme', status: 'applied' });
    await api.post('/api/searches').send({ name: 'CDI' }).expect(201);
    await createApp_(api, { company: 'Globex', status: 'applied' });
    expect((await api.get('/api/applications')).body.data).toHaveLength(1);
    const { data } = (await api.get('/api/progress').expect(200)).body;
    expect(data).toMatchObject({ xp: 20, level: 1 });
    expect(data.achievements.find((a: { id: string }) => a.id === 'sent-10')).toMatchObject({ count: 2, goal: 10 });
  });

  it('exporte puis restaure une sauvegarde complète', async () => {
    const app = await createApp_(api, { company: 'Acme', status: 'applied', tags: ['data'] });
    await api.post(`/api/applications/${app.id}/events`).send({ type: 'note', date: '2026-11-12', title: 'Appel' });
    const backup = (await api.get('/api/backup').expect(200)).body.data as Backup;
    expect(backup.version).toBe(2);
    expect(backup.applications).toHaveLength(1);
    expect(backup.events.length).toBeGreaterThanOrEqual(2);

    await api.post('/api/backup/reset').send({ confirm: 'non' }).expect(400);
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    expect((await api.get('/api/applications')).body.data).toHaveLength(0);

    const orphan = { ...backup.events[0], id: 'orphan', applicationId: 'missing' };
    const restored = await api
      .post('/api/backup/restore')
      .send({ ...backup, events: [...backup.events, orphan], settings: { followUpDays: 21 } })
      .expect(200);
    expect(restored.body.data).toEqual({ applications: 1, events: backup.events.length });

    const apps = (await api.get('/api/applications')).body.data as Application[];
    expect(apps[0]).toMatchObject({ company: 'Acme', tags: ['data'] });
    expect((await api.get('/api/settings')).body.data.followUpDays).toBe(21);
  });

  it('garde le premier de chaque identifiant en double dans une sauvegarde', async () => {
    const app = await createApp_(api, { company: 'Acme', status: 'applied' });
    await api.post(`/api/applications/${app.id}/events`).send({ type: 'note', date: '2026-11-12', title: 'Appel' });
    const backup = (await api.get('/api/backup').expect(200)).body.data as Backup;
    const restored = await api
      .post('/api/backup/restore')
      .send({
        ...backup,
        applications: [...backup.applications, { ...backup.applications[0], company: 'Copie' }],
        events: [...backup.events, ...backup.events.map((event) => ({ ...event, title: 'Copie' }))],
      })
      .expect(200);
    expect(restored.body.data).toEqual({ applications: 1, events: backup.events.length });

    const after = (await api.get('/api/backup')).body.data as Backup;
    expect(after.applications.map((a) => a.company)).toEqual(['Acme']);
    expect(after.events).toHaveLength(backup.events.length);
    expect(after.events.some((event) => event.title === 'Copie')).toBe(false);
  });

  it('refuse une sauvegarde invalide', async () => {
    await api.post('/api/backup/restore').send({ version: 3, exportedAt: '', applications: [], events: [] }).expect(400);
  });

  it('charge puis efface les données d’exemple sans toucher aux vraies données', async () => {
    expect((await api.get('/api/backup/sample').expect(200)).body.data).toEqual({ active: false });
    await api.delete('/api/backup/sample').expect(400);

    const loaded = await api.post('/api/backup/sample').expect(200);
    expect(loaded.body.data.applications).toBeGreaterThan(10);
    expect((await api.get('/api/backup/sample')).body.data).toEqual({ active: true });
    expect((await api.get('/api/settings')).body.data).not.toHaveProperty('sampleData');
    await api.post('/api/backup/sample').expect(400);

    await api.put('/api/settings').send({ weeklyGoal: 9 }).expect(200);
    await api.delete('/api/backup/sample').expect(200);
    expect((await api.get('/api/applications')).body.data).toHaveLength(0);
    expect((await api.get('/api/backup/sample')).body.data).toEqual({ active: false });
    expect((await api.get('/api/settings')).body.data).toEqual(DEFAULT_SETTINGS);
    const columns = (await api.get('/api/pipeline/columns')).body.data as { label: string }[];
    expect(columns.map((c) => c.label)).toEqual(['À trier', 'Idée', 'À postuler', 'Postulée', 'Entretien', 'Acceptée', 'Refusée', 'Abandonnée']);
  });

  it('refuse les données d’exemple si des candidatures existent déjà', async () => {
    await createApp_(api, { company: 'Acme' });
    await api.post('/api/backup/sample').expect(400);
    expect((await api.get('/api/applications')).body.data).toHaveLength(1);
  });

  it('les exemples de la visite ne touchent ni au travail déjà fait ni à ce qui est créé ensuite', async () => {
    await api.put('/api/settings').send({ weeklyGoal: 9 }).expect(200);
    const columns = (await api.get('/api/pipeline/columns')).body.data;

    const loaded = await api.post('/api/backup/sample/tour').expect(200);
    expect(loaded.body.data.applications).toBeGreaterThan(10);
    const apps = (await api.get('/api/applications')).body.data as { status: string }[];
    // Le tri de la visite porte sur la seule offre de l'utilisateur.
    expect(apps.filter((a) => a.status === 'to_sort')).toHaveLength(0);
    expect(apps.every((a) => (columns as { id: string }[]).some((c) => c.id === a.status))).toBe(true);
    expect((await api.get('/api/pipeline/columns')).body.data).toEqual(columns);
    expect((await api.get('/api/settings')).body.data.weeklyGoal).toBe(9);
    // Ce n'est pas le mode « exemple » : pas de bandeau, pas de remise à zéro possible.
    expect((await api.get('/api/backup/sample')).body.data).toEqual({ active: false });
    await api.delete('/api/backup/sample').expect(400);

    await createApp_(api, { company: 'Acme' });
    const ended = await api.delete('/api/backup/sample/tour').expect(200);
    expect(ended.body.data.removed).toBe(loaded.body.data.applications);
    const left = (await api.get('/api/applications')).body.data as { company: string }[];
    expect(left.map((a) => a.company)).toEqual(['Acme']);
    expect((await api.get('/api/events')).body.data.filter((e: { applicationId: string }) => e.applicationId.startsWith('demo-'))).toEqual([]);
  });

  it('la visite ne charge rien par-dessus des candidatures, et ne retire rien sans avoir chargé', async () => {
    await api.post('/api/backup/sample').expect(200);
    const before = (await api.get('/api/applications')).body.data.length;
    expect((await api.post('/api/backup/sample/tour').expect(200)).body.data.applications).toBe(0);
    expect((await api.delete('/api/backup/sample/tour').expect(200)).body.data.removed).toBe(0);
    expect((await api.get('/api/applications')).body.data).toHaveLength(before);
  });

  it('une restauration met fin au mode exemple', async () => {
    await api.post('/api/backup/sample').expect(200);
    const backup = (await api.get('/api/backup')).body.data as Backup;
    await api.post('/api/backup/restore').send(backup).expect(200);
    expect((await api.get('/api/backup/sample')).body.data).toEqual({ active: false });
  });
});

describe('API sauvegardes automatiques et système', () => {
  let dir: string;
  let opened: string[];
  let shown: string[];
  let quits: number;
  let restarts: number;
  let installs: string[];
  let fetched: string[];
  let uninstalls: (RemovalPlan & { deleteData: boolean })[];

  function setupDesktop(withUninstaller = false) {
    const db = openDatabase(':memory:');
    return apiClient(
      createApp({
        db,
        now: () => NOW,
        desktop: (services) =>
          createDesktop({
            services,
            dataFile: join(dir, 'r-tracker.db'),
            backupDir: join(dir, 'backups'),
            url: 'http://localhost:18742',
            packaged: true,
            send: async () => true,
            notificationsSupported: true,
            autostart: createAutostart(false),
            suggestions: () => [{ label: 'OneDrive', path: join(dir, 'OneDrive', 'R-Tracker') }],
            openFolder: (path) => opened.push(path),
            show: (path) => shown.push(path),
            windowed: true,
            uninstaller: withUninstaller
              ? { method: 'uninstaller', command: null, run: async (plan, deleteData) => void uninstalls.push({ ...plan, deleteData }) }
              : null,
            quit: () => quits++,
            restart: () => restarts++,
            installer: {
              supported: true,
              install: async (version) => {
                installs.push(version);
                return { version };
              },
            },
            updates: createUpdateChecker({
              settings: services.settings,
              current: '2.0.0',
              repo: 'exemple/stage',
              enabledByDefault: true,
              installable: true,
              now: () => NOW,
              fetch: async (url) => {
                fetched.push(String(url));
                return new Response(JSON.stringify({ tag_name: 'v2.1.0', html_url: 'https://github.com/exemple/stage/releases/tag/v2.1.0', published_at: '2026-11-01T10:00:00Z' }));
              },
            }),
          }),
      }),
    );
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-api-'));
    opened = [];
    shown = [];
    quits = 0;
    restarts = 0;
    installs = [];
    fetched = [];
    uninstalls = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('sont inertes par défaut : pas de dossier, pas de notification, pas d’arrêt', async () => {
    const api = setup();
    expect((await api.get('/api/backup/auto')).body.data).toMatchObject({ enabled: true, folder: null, files: [] });
    expect((await api.get('/api/system')).body.data).toEqual({
      dataFile: ':memory:',
      packaged: false,
      notifications: { enabled: true, hour: 9, beforeInterview: true, supported: false },
      autostart: { available: false, enabled: false },
      keepRunning: { available: false, enabled: false },
      uninstall: { available: false, method: null, command: null, dataFolder: '', backupFolder: null, backupCopies: 0 },
      canQuit: false,
      errorLog: false,
      version: VERSION,
    });
    await api.post('/api/backup/auto/run').expect(400);
    await api.post('/api/system/log/open').expect(400);
    await api.post('/api/system/quit').expect(400);
    await api.put('/api/system/autostart').send({ enabled: true }).expect(400);
    await api.put('/api/system/keep-running').send({ enabled: true }).expect(400);
    await api.post('/api/system/uninstall').send({ deleteData: false }).expect(400);
  });

  it('application de bureau : fermer la fenêtre garde R-Tracker ouvert, sauf si on le désactive', async () => {
    const api = setupDesktop();
    expect((await api.get('/api/system')).body.data.keepRunning).toEqual({ available: true, enabled: true });
    const off = (await api.put('/api/system/keep-running').send({ enabled: false }).expect(200)).body.data;
    expect(off.keepRunning).toEqual({ available: true, enabled: false });
    expect((await api.get('/api/system')).body.data.keepRunning.enabled).toBe(false);
    await api.put('/api/system/keep-running').send({ enabled: 'non' }).expect(400);
    await api.put('/api/system/keep-running').send({ enabled: true }).expect(200);
    expect((await api.get('/api/system')).body.data.keepRunning.enabled).toBe(true);
  });

  it('désinstallation : répond d’abord, puis retire l’application ; les données ne partent qu’avec la confirmation tapée', async () => {
    const api = setupDesktop(true);
    const status = (await api.get('/api/system')).body.data.uninstall;
    expect(status).toMatchObject({ available: true, method: 'uninstaller', dataFolder: dir });

    await api.post('/api/system/uninstall').send({}).expect(400);
    await api.post('/api/system/uninstall').send({ deleteData: 'oui' }).expect(400);
    const refused = await api.post('/api/system/uninstall').send({ deleteData: true }).expect(400);
    expect(refused.body.error.message).toContain('Tapez SUPPRIMER');
    await api.post('/api/system/uninstall').send({ deleteData: true, confirm: 'non' }).expect(400);
    expect(uninstalls).toEqual([]);

    const kept = await api.post('/api/system/uninstall').send({ deleteData: false }).expect(200);
    expect(kept.body.data).toEqual({ uninstalling: true, method: 'uninstaller', command: null });
    await vi.waitFor(() => expect(uninstalls).toEqual([{ remove: [], removeIfEmpty: [], deleteData: false }]));

    await api.post('/api/system/uninstall').send({ deleteData: true, confirm: 'SUPPRIMER' }).expect(200);
    await vi.waitFor(() => expect(uninstalls).toHaveLength(2));
    expect(uninstalls[1]).toMatchObject({ deleteData: true, removeIfEmpty: [join(dir, 'backups'), join(dir, 'mcp'), dir] });
    expect(uninstalls[1]!.remove).toContain(join(dir, 'r-tracker.db'));
  });

  it('sauvegardent, listent et restaurent une copie, avec une copie de sécurité avant', async () => {
    const api = setupDesktop();
    await createApp_(api, { company: 'Alpha' });
    const run = (await api.post('/api/backup/auto/run').expect(200)).body.data;
    expect(run.unchanged).toBe(false);
    expect(run.status.files).toHaveLength(1);
    const name = run.status.files[0].name as string;

    await createApp_(api, { company: 'Bêta' });
    const restored = await api.post('/api/backup/auto/restore').send({ name }).expect(200);
    expect(restored.body.data.applications).toBe(1);
    const files = (await api.get('/api/backup/auto')).body.data.files as { applications: number }[];
    expect(files.map((f) => f.applications).sort()).toEqual([1, 2]);

    await api.post('/api/backup/auto/restore').send({ name: '../secret.json' }).expect(404);
    await api.post('/api/backup/auto/open').expect(200);
    expect(opened).toEqual([join(dir, 'backups')]);
  });

  it('font une copie de sécurité avant « Tout supprimer »', async () => {
    const api = setupDesktop();
    await createApp_(api, { company: 'Alpha' });
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    const files = (await api.get('/api/backup/auto')).body.data.files as { applications: number }[];
    expect(files.map((f) => f.applications)).toEqual([1]);
  });

  it('changent de dossier et valident les réglages', async () => {
    const api = setupDesktop();
    const chosen = join(dir, 'OneDrive', 'R-Tracker');
    const res = await api.put('/api/backup/auto').send({ dir: chosen, keep: 14 }).expect(200);
    expect(res.body.data).toMatchObject({ dir: chosen, folder: chosen, keep: 14, defaultFolder: join(dir, 'backups') });
    await api.put('/api/backup/auto').send({ keep: 0 }).expect(400);
    await api.put('/api/backup/auto').send({ dir: 'relatif' }).expect(400);
  });

  it('règlent les notifications, en envoient une d’essai et arrêtent l’application', async () => {
    const api = setupDesktop();
    const res = await api.put('/api/system/notifications').send({ hour: 8, beforeInterview: false }).expect(200);
    expect(res.body.data.notifications).toEqual({ enabled: true, hour: 8, beforeInterview: false, supported: true });
    await api.put('/api/system/notifications').send({ hour: 24 }).expect(400);
    expect((await api.post('/api/system/notifications/test').expect(200)).body.data).toEqual({ sent: true });

    await api.post('/api/system/quit').expect(200);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(quits).toBe(1);
  });

  it('signalent une version plus récente, à la demande et sans réseau par défaut', async () => {
    const inert = setup();
    expect((await inert.get('/api/system/updates')).body.data).toMatchObject({ current: VERSION, enabled: false, latest: null, available: false });
    expect((await inert.post('/api/system/updates/check').expect(200)).body.data).toMatchObject({ failed: true, available: false });

    const api = setupDesktop();
    const res = await api.post('/api/system/updates/check').expect(200);
    expect(res.body.data).toEqual({
      current: '2.0.0',
      enabled: true,
      checkedAt: NOW.toISOString(),
      latest: { version: '2.1.0', url: 'https://github.com/exemple/stage/releases/tag/v2.1.0', publishedAt: '2026-11-01T10:00:00Z' },
      available: true,
      failed: false,
      installable: true,
    });
    expect(fetched).toEqual(['https://api.github.com/repos/exemple/stage/releases/latest']);
    expect((await api.put('/api/system/updates').send({ enabled: false }).expect(200)).body.data.enabled).toBe(false);
  });

  it('ouvrent la fenêtre à la demande de l’extension appairée', async () => {
    const api = setupDesktop();
    const code = (await api.get('/api/system/extension').expect(200)).body.data.pairingCode as string;
    const open = (body: object) => api.post('/api/extension/open').set(CLIENT_HEADER, code).send(body);
    expect((await open({ page: 'pipeline', app: 'a b&c' }).expect(200)).body.data).toEqual({ opened: true });
    await open({ page: 'tri' }).expect(200);
    expect(shown).toEqual(['/pipeline?app=a%20b%26c', '/tri']);
  });

  it('installent la nouvelle version trouvée, puis relancent l’application', async () => {
    const inert = setup();
    expect((await inert.post('/api/system/updates/install').expect(400)).body.error.message).toMatch(/qu’avec l’exécutable/);

    const api = setupDesktop();
    expect((await api.post('/api/system/updates/install').expect(400)).body.error.message).toBe('Aucune nouvelle version à installer.');
    await api.post('/api/system/updates/check').expect(200);
    expect((await api.post('/api/system/updates/install').expect(200)).body.data).toEqual({ version: '2.1.0' });
    expect(installs).toEqual(['2.1.0']);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(restarts).toBe(1);
  });
});

describe('API des versions expérimentales', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'r-tracker-essai-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function setup(current: string) {
    const installs: (string | undefined)[][] = [];
    const respondWith = async (url: unknown) => new Response(JSON.stringify(String(url).endsWith('/latest')
      ? { tag_name: 'v3.1.0', html_url: 'https://github.com/exemple/stage/releases/tag/v3.1.0' }
      : [{ tag_name: `${tagPrefix('raisin')}3.1.1-beta.5` }]));
    const api = apiClient(createApp({
      db: openDatabase(':memory:'),
      desktop: (services) => createDesktop({
        services, dataFile: join(dir, 'r-tracker.db'), backupDir: join(dir, 'backups'), url: '', packaged: true, send: async () => true,
        notificationsSupported: false, autostart: createAutostart(false), suggestions: () => [], openFolder: () => undefined, restart: () => undefined,
        installer: { supported: true, install: async (version, tag) => { installs.push([version, tag]); return { version }; } },
        experimental: createExperimental({ settings: services.settings, current, repo: 'exemple/stage', installable: true, fetch: respondWith }),
        updates: createUpdateChecker({ settings: services.settings, current, repo: 'exemple/stage', enabledByDefault: false, now: () => NOW, fetch: respondWith }),
      }),
    }));
    const copies = async () => ((await api.get('/api/backup/auto')).body.data as { files: unknown[] }).files.length;
    return { api, installs, copies };
  }

  it('un code installe sa version, après une copie des données', async () => {
    const { api, installs, copies } = setup('3.1.0');
    await api.post('/api/applications').send({ company: 'Globex' }).expect(201);
    expect((await api.post('/api/system/experimental/find').send({ code: 'faux' }).expect(404)).body.error.message).toBe('Aucune version ne correspond à ce code.');
    expect((await api.post('/api/system/experimental/find').send({ code: 'raisin' }).expect(200)).body.data).toEqual({ version: '3.1.1-beta.5' });
    expect(installs).toEqual([]);
    expect((await api.post('/api/system/experimental/install').send({ code: 'raisin' }).expect(200)).body.data).toEqual({ version: '3.1.1-beta.5' });
    expect(installs).toEqual([['3.1.1-beta.5', `${tagPrefix('raisin')}3.1.1-beta.5`]]);
    expect(await copies()).toBe(1);
    expect((await api.get('/api/system/experimental')).body.data).toMatchObject({ active: false, remembered: true });
    await api.post('/api/system/experimental/leave').expect(400);
  });

  it('une version expérimentale revient à la version publiée et oublie son code', async () => {
    const { api, installs, copies } = setup('3.1.1-beta.5');
    expect((await api.post('/api/system/experimental/install').send({ code: 'raisin' }).expect(400)).body.error.message).toBe('Vous avez déjà la dernière version expérimentale.');
    expect((await api.post('/api/system/experimental/leave').expect(200)).body.data).toEqual({ version: '3.1.0' });
    expect(installs).toEqual([['3.1.0', undefined]]);
    expect(await copies()).toBe(1);
    expect((await api.get('/api/system/experimental')).body.data).toMatchObject({ active: true, remembered: false });
  });

  it('n’existe pas sans application installée', async () => {
    const api = apiClient(createApp({ db: openDatabase(':memory:') }));
    expect((await api.get('/api/system/experimental')).body.data).toMatchObject({ available: false });
    await api.post('/api/system/experimental/install').send({ code: 'raisin' }).expect(400);
  });
});

describe('API de l’extension de navigateur', () => {
  const EXTENSION = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
  let api: Api;
  /** Comme l'extension appairée : elle envoie le code à la place du jeton. */
  let extension: (method: 'get' | 'post', path: string) => request.Test;
  beforeEach(async () => {
    const app = createApp({ db: openDatabase(':memory:'), now: () => NOW });
    api = apiClient(app);
    const code = (await api.get('/api/system/extension').expect(200)).body.data.pairingCode as string;
    extension = (method, path) => request(app)[method](`/api/extension${path}`).set('Origin', EXTENSION).set(CLIENT_HEADER, code);
  });

  it('refuse une extension non appairée, même avec une origine d’extension', async () => {
    const app = createApp({ db: openDatabase(':memory:'), now: () => NOW });
    for (const header of ['1', 'extension', app.locals.apiToken as string]) {
      const res = await request(app).post('/api/extension/offers').set('Origin', EXTENSION).set(CLIENT_HEADER, header)
        .send({ offer: { company: 'Intruse' } }).expect(401);
      expect(res.body.error.message).toMatch(/non appairée/);
      // L'extension doit pouvoir lire la raison du refus.
      expect(res.headers['access-control-allow-origin']).toBe(EXTENSION);
    }
    expect((await apiClient(app).get('/api/applications')).body.data).toEqual([]);
  });

  it('un nouveau code d’appairage révoque l’ancien', async () => {
    await extension('get', '/status').expect(200);
    await api.post('/api/system/extension/pairing').expect(200);
    await extension('get', '/status').expect(401);
  });

  it('sans fenêtre, laisse l’extension ouvrir son propre onglet, et ne vise que l’interface', async () => {
    expect((await extension('post', '/open').send({ page: 'tri' }).expect(200)).body.data).toEqual({ opened: false });
    await extension('post', '/open').send({ page: '../api/backup' }).expect(400);
  });

  it('n’accepte que l’extension : une page web ne peut pas ajouter d’offre', async () => {
    await request(createApp({ db: openDatabase(':memory:'), now: () => NOW }))
      .post('/api/extension/offers').set('Origin', 'https://pirate.example').set(CLIENT_HEADER, '1')
      .send({ offer: { company: 'Pirate' } }).expect(403);
    await request(createApp({ db: openDatabase(':memory:'), now: () => NOW }))
      .post('/api/extension/offers').set('Origin', EXTENSION).send({ offer: { company: 'Sans en-tête' } }).expect(403);
    const preflight = await request(createApp({ db: openDatabase(':memory:'), now: () => NOW }))
      .options('/api/extension/offers').set('Origin', EXTENSION).expect(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(EXTENSION);
    await api.get('/api/applications').set('Origin', EXTENSION).expect(403);
  });

  it('ajoute une offre à trier, une seule fois, et retient la dernière utilisation', async () => {
    const status = await extension('get', '/status').expect(200);
    expect(status.body.data).toEqual({ app: 'r-tracker', version: VERSION, language: 'fr', inbox: 'À trier' });
    expect(status.headers['access-control-allow-origin']).toBe(EXTENSION);

    const offer = { company: 'Ondine Eau', position: 'Stage Data', url: 'https://www.welcometothejungle.com/fr/companies/ondine/jobs/stage-data', source: 'Welcome to the Jungle', notes: 'Missions…' };
    const added = await extension('post', '/offers').send({ offer }).expect(201);
    expect(added.body.data.duplicate).toBe(false);
    const created = added.body.data.created as Application;
    expect(created).toMatchObject({ company: 'Ondine Eau', position: 'Stage Data', status: 'to_sort', source: 'Welcome to the Jungle' });
    const detail = await api.get(`/api/applications/${created.id}`).expect(200);
    expect(detail.body.data.events[0].title).toBe('Ajoutée depuis le navigateur');

    const again = await extension('post', '/offers').send({ offer }).expect(200);
    expect(again.body.data).toEqual({ created: null, duplicate: true });

    const lookup = await extension('post', '/lookup').send({ url: offer.url }).expect(200);
    expect(lookup.body.data.matches).toEqual([{ id: created.id, company: 'Ondine Eau', position: 'Stage Data', status: 'À trier', reason: 'url', canApply: true }]);

    expect((await api.get('/api/system/extension')).body.data).toEqual({ lastSeenAt: NOW.toISOString(), downloadUrl: '/r-tracker-extension.zip', pairingCode: expect.any(String) });
    await extension('post', '/offers').send({ offer: { company: '' } }).expect(400);
  });

  it('passe une offre repérée à « Postulée », et seulement elle', async () => {
    const offer = (await api.post('/api/applications').send({ company: 'Acme', status: 'to_sort' }).expect(201)).body.data as Application;
    const applied = await extension('post', '/applied').send({ id: offer.id }).expect(200);
    expect(applied.body.data).toEqual({ id: offer.id, status: 'Postulée' });
    const detail = (await api.get(`/api/applications/${offer.id}`).expect(200)).body.data as Application;
    expect(detail).toMatchObject({ status: 'applied', appliedAt: '2026-11-12' });

    await extension('post', '/applied').send({ id: offer.id }).expect(400);
    const lookup = await extension('post', '/lookup').send({ company: 'Acme' }).expect(200);
    expect(lookup.body.data.matches[0].canApply).toBe(false);
    await extension('post', '/applied').send({ id: 'inconnue' }).expect(404);
  });

  it('signale les annonces d’une liste déjà suivies', async () => {
    const tracked = (await api.post('/api/applications').send({
      company: 'Acme', position: 'Stage Data', status: 'applied', url: 'https://www.linkedin.com/jobs/view/4123456789/',
    }).expect(201)).body.data as Application;
    const urls = [
      'https://fr.linkedin.com/jobs/view/stage-data-at-acme-4123456789?refId=x',
      'https://www.linkedin.com/jobs/view/999/',
      'pas une adresse',
    ];
    const res = await extension('post', '/tracked').send({ urls }).expect(200);
    expect(res.body.data).toEqual({ tracked: [{ url: urls[0], id: tracked.id, company: 'Acme', status: 'Postulée' }] });
    await extension('post', '/tracked').send({ urls: Array(501).fill('https://a.example/1') }).expect(400);
  });
});

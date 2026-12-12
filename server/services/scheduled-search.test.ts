import { beforeEach, describe, expect, it } from 'vitest';
import type { SearchRun } from '../../shared/assistant';
import { DEFAULT_SEARCH_ID } from '../../shared/searches';
import { apiClient } from '../../test/api-client';
import { createApp } from '../app';
import { openDatabase } from '../db';
import type { Notification } from '../notify';
import { createServices, type Services } from '.';
import { createScheduledSearch, type ScheduleRunner } from './scheduled-search';

const URL_ = 'http://localhost:3000';

function run(patch: Partial<SearchRun> = {}): SearchRun {
  return { id: 'r1', status: 'running', startedAt: '', finishedAt: null, steps: [], added: 0, summary: '', error: '', ...patch };
}

let now: Date;
let services: Services;
let current: SearchRun | null;
let available: boolean;
let started: number;
let startError: Error | null;
let sent: Notification[];

const runner: ScheduleRunner = { isAvailable: () => available, current: () => current };

function schedule(withRunner: ScheduleRunner | null = runner) {
  return createScheduledSearch({
    services,
    runner: withRunner,
    start: () => {
      if (startError) throw startError;
      started += 1;
      current = run({ id: `r${started}` });
      return current;
    },
    notify: async (n) => sent.push(n),
    url: URL_,
  });
}

beforeEach(() => {
  now = new Date(2026, 11, 6, 20, 0); // dimanche soir
  services = createServices({ db: openDatabase(':memory:'), now: () => now });
  current = null;
  available = true;
  started = 0;
  startError = null;
  sent = [];
});

describe('recherche programmée', () => {
  it('est coupée par défaut et annonce le prochain créneau une fois activée', () => {
    const s = schedule();
    expect(s.status()).toEqual({ enabled: false, days: [1], hour: 9, lastRunAt: null, nextRunAt: null });
    const status = s.configure({ enabled: true, days: [3, 1, 1] });
    expect(status.days).toEqual([1, 3]);
    expect(status.nextRunAt).toBe(new Date(2026, 11, 7, 9).toISOString());
  });

  it('lance la recherche au créneau, une seule fois, puis annonce les offres trouvées', async () => {
    const s = schedule();
    s.configure({ enabled: true });
    await s.tick();
    expect(started).toBe(0);

    now = new Date(2026, 11, 7, 9, 1);
    await s.tick();
    await s.tick();
    expect(started).toBe(1);
    expect(s.status().lastRunAt).toBe(now.toISOString());

    current = { ...run({ id: 'r1' }), status: 'done', added: 12 };
    await s.tick();
    await s.tick();
    expect(sent).toEqual([{ title: '12 nouvelles offres à trier', body: 'Recherche programmée terminée : ouvrez R-Tracker pour les trier.', url: `${URL_}/tri` }]);
  });

  it('annonce un échec, et n’annonce pas une recherche annulée', async () => {
    const s = schedule();
    s.configure({ enabled: true });
    now = new Date(2026, 11, 7, 9, 1);
    await s.tick();
    current = { ...run({ id: 'r1' }), status: 'failed', error: 'Quota atteint' };
    await s.tick();
    expect(sent.map((n) => [n.title, n.body])).toEqual([['La recherche programmée a échoué', 'Ouvrez R-Tracker pour en voir la raison.']]);

    now = new Date(2026, 11, 14, 9, 1);
    await s.tick();
    current = { ...run({ id: 'r2' }), status: 'cancelled' };
    await s.tick();
    expect(sent).toHaveLength(1);
  });

  it('attend la fin d’une recherche manuelle avant de lancer la sienne', async () => {
    const s = schedule();
    s.configure({ enabled: true });
    now = new Date(2026, 11, 7, 9, 1);
    current = run({ id: 'manuelle' });
    await s.tick();
    expect(started).toBe(0);
    current = { ...current, status: 'done' };
    await s.tick();
    expect(started).toBe(1);
    expect(sent).toEqual([]); // la recherche manuelle ne donne pas lieu à une notification
  });

  it('passe le créneau sans rien lancer si Claude Code manque ou si le profil est vide', async () => {
    const s = schedule();
    s.configure({ enabled: true });
    now = new Date(2026, 11, 7, 9, 1);
    available = false;
    await s.tick();
    expect(started).toBe(0);
    expect(s.status().lastRunAt).toBe(now.toISOString());

    available = true;
    startError = new Error('Indiquez au moins un métier');
    now = new Date(2026, 11, 14, 9, 1);
    await s.tick();
    expect(s.status().lastRunAt).toBe(now.toISOString());
  });

  it('ne lance rien pour une recherche archivée', async () => {
    const s = schedule();
    s.configure({ enabled: true });
    services.searches.create({ name: 'CDI 2027', copyProfile: false });
    services.searches.update(DEFAULT_SEARCH_ID, { archived: true });
    services.searches.activate(DEFAULT_SEARCH_ID);
    now = new Date(2026, 11, 7, 9, 1);
    await s.tick();
    expect(started).toBe(0);
    expect(s.status().lastRunAt).toBe(now.toISOString());
  });

  it('ne fait rien sans lanceur (démonstration)', async () => {
    const s = schedule(null);
    s.configure({ enabled: true });
    now = new Date(2026, 11, 7, 9, 1);
    await s.tick();
    expect(s.status().lastRunAt).toBeNull();
  });

  it('refuse un réglage invalide', () => {
    expect(() => schedule().configure({ hour: 24 })).toThrow();
  });
});

describe('réglage par l’API', () => {
  it('lit et modifie le programme, et refuse un jour inconnu', async () => {
    const api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => now }));
    expect((await api.get('/api/assistant/schedule').expect(200)).body.data.enabled).toBe(false);
    const res = await api.put('/api/assistant/schedule').send({ enabled: true, days: [1, 4], hour: 8 }).expect(200);
    expect(res.body.data).toMatchObject({ enabled: true, days: [1, 4], hour: 8, nextRunAt: new Date(2026, 11, 7, 8).toISOString() });
    await api.put('/api/assistant/schedule').send({ days: [7] }).expect(400);
  });
});

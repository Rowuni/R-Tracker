import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEWS } from '../shared/news';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase, type Db } from './db';

const ALL = NEWS.map((item) => item.id);
let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'r-tracker-news-'));
  db = openDatabase(join(dir, 'test.db'));
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Comme au lancement suivant de l'application. */
function relaunch() {
  db.close();
  db = openDatabase(join(dir, 'test.db'));
  return apiClient(createApp({ db }));
}
/** Une base de la 3.0.0 : même format, sans la version de création. */
const asIn300 = () => db.exec("DELETE FROM settings WHERE key = 'createdWith'");
const pending = async (api = relaunch()) => (await api.get('/api/news').expect(200)).body.data as string[];

describe('nouveautés', () => {
  it('ne signale rien à une nouvelle installation, même relancée', async () => {
    expect(await pending()).toEqual([]);
    expect(await pending()).toEqual([]);
  });

  it('signale les nouveautés à une base de la 3.0.0', async () => {
    asIn300();
    expect(await pending()).toEqual(ALL);
  });

  it('ne signale que les nouveautés plus récentes que la base', async () => {
    db.exec(`UPDATE settings SET value = '"3.0.9"' WHERE key = 'createdWith'`);
    expect(await pending()).toEqual(ALL);
    db.exec(`UPDATE settings SET value = '"3.1.0"' WHERE key = 'createdWith'`);
    expect(await pending()).toEqual([]);
  });

  it('retient ce qui a été vu, une chose à la fois', async () => {
    asIn300();
    const api = relaunch();
    const res = await api.post('/api/news/seen').send({ ids: ['assistant'] }).expect(200);
    expect(res.body.data).toEqual(ALL.filter((id) => id !== 'assistant'));
    await api.post('/api/news/seen').send({ ids: ['assistant', 'assistant:profil'] }).expect(200);
    expect(await pending()).toEqual(['assistant:recherche', 'assistant:prompts']);
  });

  it('refuse une nouveauté inconnue', async () => {
    await relaunch().post('/api/news/seen').send({ ids: ['autre'] }).expect(400);
  });

  it('garde ce qui a été vu après une remise à zéro', async () => {
    asIn300();
    const api = relaunch();
    await api.post('/api/news/seen').send({ ids: ALL }).expect(200);
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    expect(await pending()).toEqual([]);
  });
});

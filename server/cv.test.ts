import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CvContent, StoredCv } from '../shared/cv/model';
import type { Backup } from '../shared/schema';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createServices } from './services';
import { createAutoBackup } from './services/auto-backup';

const NOW = new Date(2026, 11, 25, 10, 0);
const CV: CvContent = { fileName: 'cv.pdf', pages: 1, columns: false, text: 'Camille Exemple\nData analyst' };
const STORED: StoredCv = { ...CV, importedAt: NOW.toISOString() };

let api: ReturnType<typeof apiClient>;
beforeEach(() => {
  api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
});

const current = async () => (await api.get('/api/cv').expect(200)).body.data as StoredCv | null;
const backup = async () => (await api.get('/api/backup').expect(200)).body.data as Backup;

describe('API du CV', () => {
  it('enregistre, remplace et supprime un seul CV', async () => {
    expect(await current()).toBeNull();
    await api.put('/api/cv').send(CV).expect(200);
    expect(await current()).toEqual(STORED);
    await api.put('/api/cv').send({ ...CV, fileName: 'autre.docx', pages: null }).expect(200);
    expect(await current()).toMatchObject({ fileName: 'autre.docx', pages: null });
    await api.delete('/api/cv').expect(200);
    expect(await current()).toBeNull();
  });

  it('refuse un contenu invalide sans toucher au CV enregistré', async () => {
    await api.put('/api/cv').send(CV).expect(200);
    for (const bad of [{ text: '  ' }, { text: 'x'.repeat(50_001) }, { pages: 0 }, { fileName: '' }, { columns: 'oui' }]) {
      await api.put('/api/cv').send({ ...CV, ...bad }).expect(400);
    }
    expect(await current()).toEqual(STORED);
  });

  it('reste quand on efface les candidatures', async () => {
    await api.put('/api/cv').send(CV).expect(200);
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    expect(await current()).toEqual(STORED);
  });
});

describe('CV et sauvegardes', () => {
  it('le CV fait partie de la sauvegarde et revient avec elle', async () => {
    await api.put('/api/cv').send(CV).expect(200);
    const saved = await backup();
    expect(saved.cv).toEqual(STORED);
    await api.delete('/api/cv').expect(200);
    await api.post('/api/backup/restore').send(saved).expect(200);
    expect(await current()).toEqual(STORED);
  });

  it('une sauvegarde sans CV l’efface, une sauvegarde plus ancienne le garde', async () => {
    const { cv, ...older } = await backup();
    expect(cv).toBeNull();
    await api.put('/api/cv').send(CV).expect(200);
    await api.post('/api/backup/restore').send(older).expect(200);
    expect(await current()).toEqual(STORED);
    await api.post('/api/backup/restore').send({ ...older, cv }).expect(200);
    expect(await current()).toBeNull();
  });

  it('les données d’exemple ne remplacent pas le CV de la personne', async () => {
    await api.put('/api/cv').send(CV).expect(200);
    await api.post('/api/backup/sample').expect(200);
    expect(await current()).toEqual(STORED);
  });

  it('un CV sans candidature est copié automatiquement', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-cv-'));
    try {
      const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
      const auto = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: dir, now: () => NOW });
      expect(auto.saveNow().unchanged).toBe(true);
      services.cv.set(STORED);
      expect(auto.saveNow().unchanged).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('la démonstration en montre un', () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    services.backup.restore(demoBackup(NOW, 'en'));
    expect(services.cv.get()?.text).toContain('Data analyst');
  });
});

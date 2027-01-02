import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_CVS, MAX_PREVIEW_CHARS, type CvInput, type CvLayout, type StoredCv } from '../shared/cv/model';
import { backupSchema, type Backup } from '../shared/schema';
import { apiClient } from '../test/api-client';
import { createApp } from './app';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createServices } from './services';
import { createAutoBackup } from './services/auto-backup';

const NOW = new Date(2026, 11, 25, 10, 0);
const PAGE = `data:image/webp;base64,${'A'.repeat(40)}`;
const CV: CvInput = { fileName: 'cv.pdf', pages: 1, columns: false, text: 'Camille Exemple\nData analyst', layout: null, preview: [PAGE] };
const WORD: CvInput = { ...CV, fileName: 'autre.docx', pages: null, preview: [] };
const { preview: _preview, ...CONTENT } = CV;
const LAYOUT: CvLayout = {
  pages: [{ width: 595, height: 842, dark: false, image: 0, fill: 0.5 }], boxes: [[0, 0.1, 0.1, 0.3, 0.02], [0, 0.1, 0.15, 0.2, 0.02]],
  hidden: [1], faint: [], grid: [], columnStart: null, smallText: false, tightMargins: false, headerContact: false,
};
const BACKED_UP = { ...CV, id: 'cv-1', importedAt: NOW.toISOString(), dismissed: [] };

let api: ReturnType<typeof apiClient>;
beforeEach(() => {
  api = apiClient(createApp({ db: openDatabase(':memory:'), now: () => NOW }));
});

const list = async () => (await api.get('/api/cvs').expect(200)).body.data as StoredCv[];
const add = async (cv: CvInput = CV) => (await api.post('/api/cvs').send(cv).expect(201)).body.data as StoredCv;
const previewOf = async (id: string) => (await api.get(`/api/cvs/${id}/preview`).expect(200)).body.data as string[];
const backup = async () => (await api.get('/api/backup').expect(200)).body.data as Backup;

describe('API des CV', () => {
  it('garde plusieurs CV, dans l’ordre d’ajout, sans leur aperçu dans la liste', async () => {
    expect(await list()).toEqual([]);
    const first = await add();
    const second = await add(WORD);
    expect(first).toEqual({ ...CONTENT, id: first.id, importedAt: NOW.toISOString(), dismissed: [] });
    expect(await list()).toEqual([first, second]);
    expect(await previewOf(first.id)).toEqual([PAGE]);
    expect(await previewOf(second.id)).toEqual([]);
  });

  it('remplace et supprime un CV sans toucher aux autres', async () => {
    const [first, second] = [await add(), await add(WORD)];
    await api.put(`/api/cvs/${first.id}`).send({ ...CV, fileName: 'nouveau.pdf', preview: [PAGE, PAGE] }).expect(200);
    expect((await list()).map((cv) => cv.fileName)).toEqual(['nouveau.pdf', 'autre.docx']);
    expect(await previewOf(first.id)).toHaveLength(2);
    await api.delete(`/api/cvs/${first.id}`).expect(200);
    expect(await list()).toEqual([second]);
  });

  it('répond 404 pour un CV inconnu', async () => {
    await api.get('/api/cvs/inconnu/preview').expect(404);
    await api.put('/api/cvs/inconnu').send(CV).expect(404);
    await api.patch('/api/cvs/inconnu').send({ dismissed: [] }).expect(404);
    await api.delete('/api/cvs/inconnu').expect(404);
  });

  it('refuse un contenu invalide sans rien enregistrer', async () => {
    const page = 'data:image/webp;base64,';
    for (const bad of [
      { text: '  ' }, { text: 'x'.repeat(50_001) }, { pages: 0 }, { fileName: '' }, { columns: 'oui' }, { preview: undefined },
      { preview: ['https://exemple.example/page.png'] }, { preview: ['data:text/html;base64,AAAA'] }, { preview: Array.from({ length: 11 }, () => PAGE) },
      { preview: [page + 'A'.repeat(MAX_PREVIEW_CHARS / 2), page + 'A'.repeat(MAX_PREVIEW_CHARS / 2)] },
    ]) {
      await api.post('/api/cvs').send({ ...CV, ...bad }).expect(400);
    }
    expect(await list()).toEqual([]);
  });

  it('garde les mesures de la page, et refuse des mesures invalides', async () => {
    const cv = await add({ ...CV, layout: LAYOUT });
    expect((await list())[0].layout).toEqual(LAYOUT);
    for (const bad of [{ hidden: [-1] }, { boxes: [[0, 1]] }, { pages: [{ width: 0 }] }, { smallText: 'non' }]) {
      await api.put(`/api/cvs/${cv.id}`).send({ ...CV, layout: { ...LAYOUT, ...bad } }).expect(400);
    }
  });

  it('retient les remarques ignorées, même quand le CV est remplacé', async () => {
    const { id } = await add();
    await api.patch(`/api/cvs/${id}`).send({ dismissed: ['two-pages'] }).expect(200);
    await api.put(`/api/cvs/${id}`).send({ ...CV, fileName: 'v2.pdf' }).expect(200);
    expect(await list()).toMatchObject([{ fileName: 'v2.pdf', dismissed: ['two-pages'] }]);
    expect((await backup()).cvs?.[0].dismissed).toEqual(['two-pages']);
    await api.patch(`/api/cvs/${id}`).send({ dismissed: 'tout' }).expect(400);
  });

  it('accepte un aperçu de la taille maximale', async () => {
    const page = 'data:image/webp;base64,';
    await add({ ...CV, preview: [page + 'A'.repeat(MAX_PREVIEW_CHARS - page.length)] });
  });

  it('limite le nombre de CV', async () => {
    for (let i = 0; i < MAX_CVS; i += 1) await add();
    const { body } = await api.post('/api/cvs').send(CV).expect(400);
    expect(body.error.message).toContain(`${MAX_CVS} CV`);
  });

  it('restent quand on efface les candidatures', async () => {
    const cv = await add();
    await api.post('/api/backup/reset').send({ confirm: 'SUPPRIMER' }).expect(200);
    expect(await list()).toEqual([cv]);
  });
});

describe('CV et sauvegardes', () => {
  it('font partie de la sauvegarde, avec leur aperçu, et reviennent avec elle', async () => {
    const cvs = [await add(), await add(WORD)];
    const saved = await backup();
    expect(saved.cvs).toEqual([{ ...cvs[0], preview: [PAGE] }, { ...cvs[1], preview: [] }]);
    for (const { id } of cvs) await api.delete(`/api/cvs/${id}`).expect(200);
    await api.post('/api/backup/restore').send({ ...saved, cvs: [...saved.cvs!, saved.cvs![0]] }).expect(200);
    expect(await list()).toEqual(cvs);
    expect(await previewOf(cvs[0].id)).toEqual([PAGE]);
  });

  it('une sauvegarde sans CV les efface, une sauvegarde plus ancienne les garde', async () => {
    const { cvs, ...older } = await backup();
    expect(cvs).toEqual([]);
    const cv = await add();
    await api.post('/api/backup/restore').send(older).expect(200);
    expect(await list()).toEqual([cv]);
    await api.post('/api/backup/restore').send({ ...older, cvs }).expect(200);
    expect(await list()).toEqual([]);
  });

  it('une date d’import illisible est refusée', async () => {
    const saved = await backup();
    await api.post('/api/backup/restore').send({ ...saved, cvs: [{ ...BACKED_UP, importedAt: 'abc' }] }).expect(400);
  });

  it('les données d’exemple ne remplacent pas les CV de la personne', async () => {
    const cv = await add();
    await api.post('/api/backup/sample').expect(200);
    expect(await list()).toEqual([cv]);
  });

  it('un CV sans candidature est copié automatiquement', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-cv-'));
    try {
      const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
      const auto = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: dir, now: () => NOW });
      expect(auto.saveNow().unchanged).toBe(true);
      services.cvs.insert(BACKED_UP);
      expect(auto.saveNow().unchanged).toBe(false);
      expect(auto.saveNow().unchanged).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('la démonstration en montre un, avec sa page', () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    const demo = backupSchema.parse(demoBackup(NOW, 'en'));
    services.backup.restore(demo);
    expect(services.cvs.list()[0].text).toContain('Data analyst');
    const [, base64] = services.cvs.exportAll()[0].preview[0].split(',');
    expect(Buffer.from(base64, 'base64').toString('utf8')).toContain('Camille Example');
  });
});

describe('passage d’un CV unique à plusieurs', () => {
  const migrated = (stored: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-cv-'));
    const file = join(dir, 'suivi.db');
    try {
      const old = openDatabase(file);
      old.exec('DROP TABLE cvs; PRAGMA user_version = 7;');
      old.prepare("INSERT INTO settings (key, value) VALUES ('cv', ?)").run(stored);
      old.close();
      const db = openDatabase(file);
      const cvs = createServices({ db }).cvs.exportAll();
      const left = db.prepare("SELECT COUNT(*) AS n FROM settings WHERE key = 'cv'").get() as { n: number };
      db.close();
      return { cvs, left: left.n };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('reprend le CV gardé dans les réglages, qui n’en contiennent plus', () => {
    const { cvs, left } = migrated(JSON.stringify({ ...CONTENT, importedAt: NOW.toISOString() }));
    expect(cvs).toEqual([{ ...CONTENT, id: expect.any(String), importedAt: NOW.toISOString(), preview: [], dismissed: [] }]);
    expect(left).toBe(0);
  });

  it('ajoute les mesures à une base qui avait déjà plusieurs CV', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-cv-'));
    const file = join(dir, 'suivi.db');
    try {
      const old = openDatabase(file);
      old.exec("ALTER TABLE cvs DROP COLUMN layout; ALTER TABLE cvs DROP COLUMN dismissed; PRAGMA user_version = 8; INSERT INTO cvs (id, file_name, pages, in_columns, text, imported_at) VALUES ('a', 'cv.pdf', 1, 0, 'Camille', '2027-01-01')");
      old.close();
      const db = openDatabase(file);
      expect(createServices({ db }).cvs.list()).toMatchObject([{ id: 'a', layout: null, dismissed: [] }]);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(['null', '{"fileName":"cv.pdf"}', 'abîmé'])('ignore %s sans empêcher le démarrage', (stored) => {
    expect(migrated(stored)).toEqual({ cvs: [], left: 0 });
  });
});

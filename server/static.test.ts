import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { openDatabase } from './db';

describe('fichiers de l’interface', () => {
  let dir: string;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'stage-static-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>app</title>');
    writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.info(1)');
    writeFileSync(join(dir, 'favicon.svg'), '<svg/>');
    app = createApp({ db: openDatabase(':memory:'), staticDir: dir });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('met en cache pour toujours les fichiers hachés', async () => {
    const res = await request(app).get('/assets/index-abc123.js').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('fait revalider index.html, pour qu’une mise à jour soit vue tout de suite', async () => {
    for (const path of ['/', '/index.html', '/pipeline']) {
      const res = await request(app).get(path).expect(200);
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.text).toContain('<title>app</title>');
    }
  });

  it('un fichier haché disparu (ancienne version) donne 404, pas la page', async () => {
    const res = await request(app).get('/assets/index-ancien.js').expect(404);
    expect(res.text).not.toContain('<title>app</title>');
  });

  it('fait revalider les autres fichiers', async () => {
    const res = await request(app).get('/favicon.svg').expect(200);
    expect(res.headers['cache-control']).toBe('no-cache');
  });
});

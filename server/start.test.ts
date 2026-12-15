import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_HEADER } from '../shared/http';
import { DEFAULT_PORT, alreadyRunning, portFrom, startServer, type RunningServer } from './start';

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => done(port));
    });
  });
}

async function applications(url: string): Promise<number> {
  const res = await fetch(`${url}/api/applications`, { headers: { [CLIENT_HEADER]: '1' } });
  return ((await res.json()) as { data: unknown[] }).data.length;
}

describe('port d’écoute', () => {
  it('prend celui de l’extension par défaut, sinon PORT', () => {
    expect(portFrom({})).toBe(DEFAULT_PORT);
    expect(portFrom({ PORT: '3400' })).toBe(3400);
  });

  it('refuse un port invalide', () => {
    for (const PORT of ['0', '70000', 'abc', '3.5']) expect(() => portFrom({ PORT })).toThrow('PORT invalide');
  });
});

describe('démarrage du serveur', () => {
  let dir = '';
  let running: RunningServer | null = null;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-start-'));
    vi.stubEnv('STAGE_DB', join(dir, 'data', 'r-tracker.db'));
    vi.stubEnv('STAGE_NOTIFICATIONS', 'off');
  });

  afterEach(async () => {
    await running?.shutdown();
    running = null;
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  it('sert l’API et l’interface, puis s’arrête une seule fois même appelé deux fois', async () => {
    const web = join(dir, 'web');
    mkdirSync(web);
    writeFileSync(join(web, 'index.html'), '<div id="root"></div>');
    const port = await freePort();
    running = await startServer({ port, webDir: web, packaged: false });

    expect(running).toMatchObject({ url: `http://localhost:${port}`, dataFile: join(dir, 'data', 'r-tracker.db'), built: true });
    expect(await alreadyRunning(running.url)).toBe(true);
    expect(await (await fetch(`${running.url}/candidatures`)).text()).toContain('id="root"');

    const server = running;
    await Promise.all([server.shutdown(), server.shutdown()]);
    expect(await alreadyRunning(server.url)).toBe(false);
    // Base refermée : le fichier peut être supprimé, même sous Windows.
    rmSync(join(dir, 'data'), { recursive: true });
  });

  it('signale une interface non construite', async () => {
    running = await startServer({ port: await freePort(), webDir: join(dir, 'absent'), packaged: false });
    expect(running.built).toBe(false);
  });

  it('rend le port occupé à l’appelant et referme la base', async () => {
    const port = await freePort();
    running = await startServer({ port, webDir: dir, packaged: false });
    vi.stubEnv('STAGE_DB', join(dir, 'autre.db'));
    await expect(startServer({ port, webDir: dir, packaged: false })).rejects.toMatchObject({ code: 'EADDRINUSE' });
    rmSync(join(dir, 'autre.db'));
  });

  it('démonstration : base d’exemple jetable, effacée à l’arrêt', async () => {
    running = await startServer({ port: await freePort(), webDir: dir, packaged: false, demo: true });
    expect(running.dataFile).not.toBe(join(dir, 'data', 'r-tracker.db'));
    expect(await applications(running.url)).toBeGreaterThan(0);
    const demo = running.dataFile;
    await running.shutdown();
    running = null;
    expect(existsSync(demo)).toBe(false);
    expect(existsSync(join(dir, 'data', 'r-tracker.db'))).toBe(false);
  });

  it('ne trouve personne là où rien n’écoute', async () => {
    expect(await alreadyRunning(`http://localhost:${await freePort()}`)).toBe(false);
  });
});

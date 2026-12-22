import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_HEADER } from '../shared/http';
import { DEFAULT_PORT, alreadyRunning, portFrom, signInLinkFor, startServer, type RunningServer } from './start';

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

const TOKEN = 'jeton-de-test-'.padEnd(32, '0');

async function applications(url: string): Promise<number> {
  const res = await fetch(`${url}/api/applications`, { headers: { [CLIENT_HEADER]: TOKEN } });
  return ((await res.json()) as { data: unknown[] }).data.length;
}

/** Fait ce que fait la page avec le code de son lien : elle l'échange contre un jeton de session. */
async function redeem(link: string): Promise<{ status: number; token: string }> {
  const url = new URL(link);
  const res = await fetch(`${url.origin}/api/session`, {
    method: 'POST',
    headers: { [CLIENT_HEADER]: '1', 'content-type': 'application/json' },
    body: JSON.stringify({ code: new URLSearchParams(url.hash.slice(1)).get('code') }),
  });
  return { status: res.status, token: ((await res.json()) as { data?: { token: string } }).data?.token ?? '' };
}

const hasIpv6 = await new Promise<boolean>((done) => {
  const probe = createServer();
  probe.once('error', () => done(false));
  probe.listen(0, '::1', () => probe.close(() => done(true)));
});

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

  it('avec une fenêtre (application de bureau), ne sert rien à un navigateur', async () => {
    const web = join(dir, 'web');
    mkdirSync(web);
    writeFileSync(join(web, 'index.html'), '<div id="root"></div>');
    running = await startServer({ port: await freePort(), webDir: web, packaged: false, windowed: true, apiToken: TOKEN });

    expect((await fetch(`${running.url}/candidatures`)).status).toBe(403);
    expect((await redeem(running.signInLink())).status).toBe(401);
    expect(await applications(running.url)).toBe(0);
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
    running = await startServer({ port: await freePort(), webDir: dir, packaged: false, demo: true, apiToken: TOKEN });
    expect(running.dataFile).not.toBe(join(dir, 'data', 'r-tracker.db'));
    expect(await applications(running.url)).toBeGreaterThan(0);
    const demo = running.dataFile;
    await running.shutdown();
    running = null;
    expect(existsSync(demo)).toBe(false);
    expect(existsSync(join(dir, 'data', 'r-tracker.db'))).toBe(false);
  });

  it('n’ouvre l’API qu’avec le code du lien, échangé une seule fois', async () => {
    running = await startServer({ port: await freePort(), webDir: dir, packaged: false });
    const api = `${running.url}/api/applications`;
    expect((await fetch(api, { headers: { [CLIENT_HEADER]: '1' } })).status).toBe(401);

    const link = running.signInLink();
    // Le code est après « # » : le navigateur ne l'envoie à aucun serveur.
    expect(link.startsWith(`${running.url}/#code=`)).toBe(true);
    const opened = await redeem(link);
    expect(opened.status).toBe(200);
    expect((await fetch(api, { headers: { [CLIENT_HEADER]: opened.token } })).status).toBe(200);
    expect((await redeem(link)).status).toBe(401);
  });

  it('un second lancement fabrique un lien, après vérification de qui répond', async () => {
    running = await startServer({ port: await freePort(), webDir: dir, packaged: false });
    const link = await signInLinkFor(running.url, running.dataFile);
    expect((await redeem(link!)).status).toBe(200);
    // Sur d'autres données, le secret diffère : pas de lien.
    expect(await signInLinkFor(running.url, join(dir, 'autres.db'))).toBeNull();
  });

  it('ne donne aucun lien à un programme qui se fait passer pour R-Tracker', async () => {
    const impostor = createHttpServer((_req, res) => res.end(JSON.stringify({ success: true, data: { status: 'ok', proof: 'invente' } })));
    const port = await freePort();
    await new Promise<void>((done) => impostor.listen(port, '127.0.0.1', done));
    try {
      expect(await signInLinkFor(`http://localhost:${port}`, join(dir, 'data', 'r-tracker.db'))).toBeNull();
    } finally {
      impostor.close();
      impostor.closeAllConnections();
    }
  });

  it.runIf(hasIpv6)('répond aussi en IPv6, et refuse de démarrer si un autre programme y écoute', async () => {
    const port = await freePort();
    running = await startServer({ port, webDir: dir, packaged: false });
    expect((await fetch(`http://[::1]:${port}/api/health`)).status).toBe(200);
    await running.shutdown();
    running = null;

    // « localhost » mène d'abord à ::1 : ce programme recevrait le jeton de la fenêtre.
    const squatter = createServer();
    await new Promise<void>((done) => squatter.listen(port, '::1', done));
    try {
      await expect(startServer({ port, webDir: dir, packaged: false })).rejects.toMatchObject({ code: 'EADDRINUSE' });
      // Rien ne reste ouvert en IPv4.
      expect(await alreadyRunning(`http://127.0.0.1:${port}`)).toBe(false);
    } finally {
      squatter.close();
    }
  });

  it('ne trouve personne là où rien n’écoute', async () => {
    expect(await alreadyRunning(`http://localhost:${await freePort()}`)).toBe(false);
  });
});

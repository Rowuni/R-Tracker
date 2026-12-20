import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE } from '../../shared/profile';
import { apiClient } from '../../test/api-client';
import { createApp } from '../app';
import { mcpLaunch } from '../config';
import { openDatabase, type Db } from '../db';
import { findClaude, searchArguments, toInvocation, usualFolders } from './claude-cli';
import { createSearchRunner, signalGroup } from './search-runner';
import { parseStreamLine } from './stream';

const FAKE = resolve(import.meta.dirname, '..', '..', 'test', 'fake-claude.mjs');

describe('recherche lancée depuis l’application', () => {
  let dir: string;
  let db: Db;
  let api: ReturnType<typeof apiClient>;
  let runner: ReturnType<typeof createSearchRunner>;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-test-'));
    const dbFile = join(dir, 'suivi.db');
    db = openDatabase(dbFile);
    const launch = mcpLaunch(dbFile);
    runner = createSearchRunner({ mcp: { ...launch, args: [...launch.args, '--search-only'] }, locate: () => FAKE });
    api = apiClient(createApp({ db, dbFile, runner }));
    await api.put('/api/profile').send({ ...DEFAULT_PROFILE, roles: ['Data engineer'] }).expect(200);
  });

  afterEach(async () => {
    runner.cancel();
    vi.unstubAllEnvs();
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  const finished = () => vi.waitFor(() => expect(runner.current()?.status).not.toBe('running'), { timeout: 15_000, interval: 50 });

  it('ajoute les offres via le vrai serveur MCP et rend compte des étapes', async () => {
    const started = await api.post('/api/assistant/search').expect(202);
    expect(started.body.data).toMatchObject({ cliAvailable: true, run: { status: 'running' } });
    await api.post('/api/assistant/search').expect(409);
    await finished();

    const { run } = (await api.get('/api/assistant').expect(200)).body.data;
    expect(run).toMatchObject({ status: 'done', added: 2, summary: 'Deux offres ajoutées.', error: '' });
    expect(run.steps.map((s: { kind: string; text: string }) => [s.kind, s.text])).toEqual([
      ['search', 'stage data engineer lyon'], ['read', 'acme.example'], ['add', 'Acme, Globex'],
    ]);
    const apps = (await api.get('/api/applications')).body.data as { company: string; status: string }[];
    expect(apps.map((a) => [a.company, a.status]).sort()).toEqual([['Acme', 'to_sort'], ['Globex', 'to_sort']]);
  }, 20_000);

  it('range les offres dans la recherche de départ, même si l’utilisateur en ouvre une autre entre-temps', async () => {
    await api.post('/api/assistant/search').expect(202);
    await api.post('/api/searches').send({ name: 'CDI 2027' }).expect(201);
    await finished();
    expect(runner.current()?.status).toBe('done');
    expect((await api.get('/api/applications')).body.data).toEqual([]);
    await api.post('/api/searches/default/activate').expect(200);
    expect((await api.get('/api/applications')).body.data).toHaveLength(2);
  }, 20_000);

  it('ne reste pas bloquée si le lancement échoue', async () => {
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, join(dir, 'absent'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await api.post('/api/assistant/search').expect(202);
    expect(res.body.data.run).toMatchObject({ status: 'failed' });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
    vi.unstubAllEnvs();
    await api.post('/api/assistant/search').expect(202);
    await finished();
    expect(runner.current()?.status).toBe('done');
  }, 20_000);

  it('attend la fin du processus avant de quitter', async () => {
    vi.stubEnv('FAKE_CLAUDE', 'slow');
    await api.post('/api/assistant/search').expect(202);
    await runner.dispose();
    expect(runner.current()?.status).toBe('cancelled');
    vi.unstubAllEnvs();
    await api.post('/api/assistant/search').expect(202);
    await finished();
  }, 20_000);

  it.each([
    ['crash', 'unknown option'],
    ['login', 'Not logged in'],
  ])('rapporte l’échec « %s »', async (scenario, message) => {
    vi.stubEnv('FAKE_CLAUDE', scenario);
    await api.post('/api/assistant/search').expect(202);
    await finished();
    expect(runner.current()).toMatchObject({ status: 'failed', error: expect.stringContaining(message) });
  }, 20_000);

  it('s’interrompt sur demande', async () => {
    vi.stubEnv('FAKE_CLAUDE', 'slow');
    await api.post('/api/assistant/search').expect(202);
    await vi.waitFor(() => expect(runner.current()?.steps).toHaveLength(2), { timeout: 15_000 });
    const res = await api.post('/api/assistant/search/cancel').expect(200);
    expect(res.body.data.run.status).toBe('cancelled');
  }, 20_000);

  it('ignore un groupe de processus déjà terminé, que macOS signale par EPERM', () => {
    const refuse = (code: string) => () => {
      throw Object.assign(new Error(`kill ${code}`), { code });
    };
    const kill = vi.spyOn(process, 'kill');
    try {
      kill.mockImplementation(refuse('EPERM'));
      expect(() => signalGroup(12345, 'SIGTERM')).not.toThrow();
      kill.mockImplementation(refuse('ESRCH'));
      expect(() => signalGroup(12345, 'SIGTERM')).not.toThrow();
      kill.mockImplementation(refuse('EINVAL'));
      expect(() => signalGroup(12345, 'SIGTERM')).toThrow(/EINVAL/);
    } finally {
      kill.mockRestore();
    }
  });

  it('exige un profil renseigné', async () => {
    await api.put('/api/profile').send(DEFAULT_PROFILE);
    const res = await api.post('/api/assistant/search').expect(400);
    expect(res.body.error.message).toContain('métier');
  });

  it('refuse si Claude Code est absent ou si la base est en mémoire', () => {
    expect(() => createSearchRunner({ mcp: mcpLaunch('x'), locate: () => null }).start('')).toThrow(/introuvable/);
    expect(() => createSearchRunner({ mcp: null, locate: () => FAKE }).start('')).toThrow(/fichier/);
  });
});

describe('Claude Code', () => {
  it('est cherché dans STAGE_CLAUDE_BIN puis dans le PATH', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-bin-'));
    writeFileSync(join(dir, 'claude.cmd'), '');
    expect(findClaude({ STAGE_CLAUDE_BIN: FAKE })).toBe(FAKE);
    expect(findClaude({ STAGE_CLAUDE_BIN: join(dir, 'absent') })).toBeNull();
    expect(findClaude({ PATH: ['/nulle-part', dir].join(delimiter) }, 'win32')).toBe(join(dir, 'claude.cmd'));
    rmSync(dir, { recursive: true });
  });

  it('cherche aussi Claude Code là où ses installateurs le mettent, hors du PATH minimal d’une application lancée par le système', () => {
    expect(usualFolders('darwin', '/Users/a')).toEqual(expect.arrayContaining([join('/Users/a', '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', join('/Users/a', '.npm-global', 'bin')]));
    expect(usualFolders('win32', 'C:\\Users\\a')).toEqual([join('C:\\Users\\a', '.local', 'bin')]);
  });

  it('n’accorde ni terminal, ni fichiers, ni réglages personnels', () => {
    const args = searchArguments('mcp.json');
    expect(args[args.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch');
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('');
    expect(args).toContain('--strict-mcp-config');
    const denied = args[args.indexOf('--disallowedTools') + 1];
    expect(denied).toContain('WebFetch(domain:localhost)');
    expect(denied).toContain('WebFetch(domain:127.0.0.1)');
  });

  it('passe par cmd.exe pour un raccourci npm, en protégeant les espaces', () => {
    const { args, verbatim } = toInvocation('C:\\Mes outils\\claude.cmd', ['--x', 'a b', '']);
    expect(verbatim).toBe(true);
    expect(args.at(-1)).toBe('""C:\\Mes outils\\claude.cmd" "--x" "a b" """');
    expect(toInvocation('/usr/bin/claude', ['-p'])).toEqual({ file: '/usr/bin/claude', args: ['-p'], verbatim: false });
  });
});

describe('parseStreamLine', () => {
  it('ignore ce qu’il ne connaît pas', () => {
    for (const line of ['', 'texte', '42', '{"type":"system"}', '{"type":"assistant","message":{"content":"x"}}']) {
      expect(parseStreamLine(line)).toEqual([]);
    }
  });

  it('signale un arrêt anormal comme un échec', () => {
    expect(parseStreamLine('{"type":"result","subtype":"error_max_turns"}')).toEqual([{ type: 'result', ok: false, text: '' }]);
  });
});

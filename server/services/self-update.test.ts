import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sha256 } from './release-archive';
import { tarGz, zip } from './release-archive.fixtures';
import { createInstaller, neighbours, releaseAsset, type InstallerDeps } from './self-update';

const NEW_PROGRAM = Buffer.from('nouvelle version '.repeat(1000));
const BASE = 'https://github.com/exemple/stage/releases/download/v2.2.0/';

describe('installation d’une nouvelle version', () => {
  let dir: string;
  let fetched: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-update-'));
    fetched = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  /** GitHub simulé : l'archive du système et le fichier des empreintes, éventuellement faussé. */
  function github(archive: Buffer, asset: string, { hash = sha256(archive), offline = false } = {}): InstallerDeps['fetch'] {
    return async (input) => {
      const url = String(input);
      fetched.push(url);
      if (offline) throw new TypeError('fetch failed');
      if (url === `${BASE}SHA256SUMS.txt`) return new Response(`${'0'.repeat(64)}  r-tracker-extension.zip\n${hash}  ${asset}\n`);
      if (url === BASE + asset) return new Response(new Uint8Array(archive));
      return new Response('introuvable', { status: 404 });
    };
  }

  function windows(overrides: Partial<InstallerDeps> = {}) {
    const execPath = join(dir, 'r-tracker.exe');
    writeFileSync(execPath, 'ancienne version');
    const archive = zip([{ name: 'r-tracker.exe', data: NEW_PROGRAM }]);
    const installer = createInstaller({
      repo: 'exemple/stage',
      execPath,
      platform: 'win32',
      arch: 'x64',
      fetch: github(archive, 'r-tracker-windows-x64.zip'),
      probe: async (file) => (readFileSync(file).equals(NEW_PROGRAM) ? '2.2.0' : 'autre'),
      ...overrides,
    });
    return { installer, execPath, archive };
  }

  const files = () => readdirSync(dir).sort();

  it('remplace l’exécutable par la version publiée et garde l’ancienne à côté', async () => {
    const { installer, execPath } = windows();
    expect(installer.supported).toBe(true);
    expect(await installer.install('2.2.0')).toEqual({ version: '2.2.0' });
    expect(readFileSync(execPath).equals(NEW_PROGRAM)).toBe(true);
    expect(readFileSync(join(dir, 'r-tracker.old.exe'), 'utf8')).toBe('ancienne version');
    expect(fetched.sort()).toEqual([`${BASE}SHA256SUMS.txt`, `${BASE}r-tracker-windows-x64.zip`]);
    // l'application redémarre : une seconde installation n'a pas lieu
    await expect(installer.install('2.2.0')).rejects.toThrow(/déjà en cours/);
  });

  it('installe aussi l’archive tar.gz de Linux, sous le nom choisi par l’utilisateur', async () => {
    const execPath = join(dir, 'mon-r-tracker');
    writeFileSync(execPath, 'ancienne version');
    const archive = tarGz([{ name: 'r-tracker', data: NEW_PROGRAM }]);
    const installer = createInstaller({
      repo: 'exemple/stage',
      execPath,
      platform: 'linux',
      arch: 'x64',
      fetch: github(archive, 'r-tracker-linux-x64.tar.gz'),
      probe: async () => '2.2.0',
    });
    await installer.install('2.2.0');
    expect(readFileSync(execPath).equals(NEW_PROGRAM)).toBe(true);
    expect(files()).toEqual(['mon-r-tracker', 'mon-r-tracker.old']);
  });

  it('ne touche à rien si le fichier téléchargé ne correspond pas à l’empreinte publiée', async () => {
    const archive = zip([{ name: 'r-tracker.exe', data: NEW_PROGRAM }]);
    const { installer, execPath } = windows({ fetch: github(archive, 'r-tracker-windows-x64.zip', { hash: 'f'.repeat(64) }) });
    await expect(installer.install('2.2.0')).rejects.toThrow(/ne correspond pas/);
    expect(readFileSync(execPath, 'utf8')).toBe('ancienne version');
    expect(files()).toEqual(['r-tracker.exe']);
    // l'échec n'empêche pas de réessayer
    await expect(installer.install('2.2.0')).rejects.toThrow(/ne correspond pas/);
  });

  it('ne touche à rien si l’archive ne contient pas le programme', async () => {
    const archive = zip([{ name: 'autre.exe', data: NEW_PROGRAM }]);
    const { installer } = windows({ fetch: github(archive, 'r-tracker-windows-x64.zip') });
    await expect(installer.install('2.2.0')).rejects.toThrow(/Archive illisible/);
    expect(files()).toEqual(['r-tracker.exe']);
  });

  it('garde l’ancienne version si la nouvelle ne se lance pas ou annonce un autre numéro', async () => {
    const crashing = windows({ probe: async () => Promise.reject(new Error('code 1')) });
    await expect(crashing.installer.install('2.2.0')).rejects.toThrow(/ne démarre pas/);
    expect(files()).toEqual(['r-tracker.exe']);

    const wrong = windows({ probe: async () => '2.1.0' });
    await expect(wrong.installer.install('2.2.0')).rejects.toThrow(/ne démarre pas/);
    expect(readFileSync(wrong.execPath, 'utf8')).toBe('ancienne version');
    expect(files()).toEqual(['r-tracker.exe']);
  });

  it('explique l’échec du téléchargement, sans réseau ou sans version publiée', async () => {
    const { installer } = windows({ fetch: github(Buffer.alloc(0), 'r-tracker-windows-x64.zip', { offline: true }) });
    await expect(installer.install('2.2.0')).rejects.toThrow(/Téléchargement impossible/);
    await expect(windows().installer.install('9.9.9')).rejects.toThrow(/Téléchargement impossible/);
  });

  it('signale un dossier où il ne peut pas écrire', async () => {
    const { installer } = windows({ execPath: join(dir, 'absent', 'r-tracker.exe') });
    await expect(installer.install('2.2.0')).rejects.toThrow(/Impossible d’écrire dans le dossier/);
  });

  it('écarte l’ancienne version encore ouverte sous un autre nom', async () => {
    const { installer, execPath } = windows();
    // une ancienne version qu'on ne peut pas effacer (ici un dossier, pour la simuler)
    mkdirSync(join(dir, 'r-tracker.old.exe'));
    writeFileSync(join(dir, 'r-tracker.old.exe', 'verrou'), '');
    await installer.install('2.2.0');
    expect(readFileSync(execPath).equals(NEW_PROGRAM)).toBe(true);
    expect(files().filter((f) => /^r-tracker\.old-\d+\.exe$/.test(f))).toHaveLength(1);
  });

  it('efface au démarrage ce qu’une installation a laissé, et rien d’autre', () => {
    const { installer } = windows();
    for (const name of ['r-tracker.old.exe', 'r-tracker.old-1765590000000.exe', 'R-Tracker.NEW.exe', 'r-tracker.old.txt', 'autre.old.exe', 'notes.txt']) {
      writeFileSync(join(dir, name), '');
    }
    installer.cleanup();
    expect(files()).toEqual(['autre.old.exe', 'notes.txt', 'r-tracker.exe', 'r-tracker.old.txt']);
    createInstaller({ repo: null, execPath: join(dir, 'absent', 'r-tracker'), platform: 'linux', arch: 'x64', fetch }).cleanup();
  });

  it('n’est possible qu’avec l’exécutable d’un système pour lequel une version est publiée', async () => {
    const base = { repo: 'exemple/stage', execPath: join(dir, 'r-tracker'), fetch: globalThis.fetch };
    expect(createInstaller({ ...base, platform: 'darwin', arch: 'arm64' }).supported).toBe(true);
    expect(createInstaller({ ...base, platform: 'darwin', arch: 'x64' }).supported).toBe(false);
    expect(createInstaller({ ...base, platform: 'linux', arch: 'x64', execPath: null }).supported).toBe(false);
    expect(createInstaller({ ...base, platform: 'linux', arch: 'x64', repo: null }).supported).toBe(false);
    const source = createInstaller({ ...base, platform: 'linux', arch: 'x64', execPath: null });
    await expect(source.install('2.2.0')).rejects.toThrow(/qu’avec l’exécutable/);
    source.cleanup();
    expect(releaseAsset('freebsd', 'x64')).toBeNull();
    expect(neighbours(join('C:', 'Apps', 'r-tracker.exe'))).toEqual({
      next: join('C:', 'Apps', 'r-tracker.new.exe'),
      previous: join('C:', 'Apps', 'r-tracker.old.exe'),
    });
    expect(existsSync(join(dir, 'r-tracker'))).toBe(false);
  });
});

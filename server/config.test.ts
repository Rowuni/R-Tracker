import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { PACKAGED, ROOT, adoptLegacyDatabase, appImageMcpDir, currentRuntime, databaseFile, helperLaunch, mcpLaunch, userDataDir } from './config';

describe('configuration', () => {
  it('place les données de l’exécutable à l’emplacement habituel de chaque système', () => {
    expect(userDataDir({ APPDATA: String.raw`C:\Users\a\AppData\Roaming` }, 'win32')).toBe(join(String.raw`C:\Users\a\AppData\Roaming`, 'R-Tracker'));
    expect(userDataDir({}, 'darwin')).toBe(join(homedir(), 'Library', 'Application Support', 'R-Tracker'));
    expect(userDataDir({ XDG_DATA_HOME: '/data' }, 'linux')).toBe(join('/data', 'r-tracker'));
    expect(userDataDir({}, 'linux')).toBe(join(homedir(), '.local', 'share', 'r-tracker'));
    expect(userDataDir({ STAGE_DATA_DIR: 'ailleurs' }, 'linux')).toBe(resolve('ailleurs'));
  });

  it('garde la base dans le dossier du projet hors exécutable', () => {
    expect(PACKAGED).toBe(false);
    expect(databaseFile({})).toBe(resolve(ROOT, 'data', 'r-tracker.db'));
    expect(databaseFile({ STAGE_DB: ':memory:' })).toBe(':memory:');
    expect(mcpLaunch(databaseFile({}))).toEqual({ command: process.execPath, args: [resolve(ROOT, 'bin', 'mcp.mjs')], env: {} });
    expect(mcpLaunch('/x.db').env).toEqual({ STAGE_DB: '/x.db' });
  });

  it('lance le serveur MCP de l’application installée avec son propre moteur Node', () => {
    const runtime = { execPath: String.raw`C:\Apps\R-Tracker\R-Tracker.exe`, electron: true, packaged: true, appDir: String.raw`C:\Apps\R-Tracker\resources\app` };
    expect(mcpLaunch(databaseFile({}), runtime)).toEqual({
      command: runtime.execPath,
      args: [join(runtime.appDir, 'mcp.cjs')],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    });
    expect(mcpLaunch('/x.db', runtime).env).toEqual({ ELECTRON_RUN_AS_NODE: '1', STAGE_DB: '/x.db' });
  });

  it('AppImage : vise le fichier .AppImage et une copie stable du serveur MCP, pas le dossier monté', () => {
    const env = { APPIMAGE: '/home/a/Apps/R-Tracker.AppImage', XDG_DATA_HOME: '/home/a/.local/share' };
    const runtime = currentRuntime({ env, execPath: '/tmp/.mount_R-TrabC12/r-tracker', dirname: '/tmp/.mount_R-TrabC12/resources/app', electron: true, packaged: true, platform: 'linux' });
    expect(runtime).toEqual({ execPath: env.APPIMAGE, electron: true, packaged: true, appDir: appImageMcpDir(env, 'linux') });
    expect(appImageMcpDir(env, 'linux')).toBe(join('/home/a/.local/share', 'r-tracker', 'mcp'));
  });

  it('hors AppImage, garde le programme et son dossier', () => {
    const runtime = currentRuntime({ env: {}, execPath: 'C:\\R\\R-Tracker.exe', dirname: 'C:\\R\\resources\\app', electron: true, packaged: true, platform: 'win32' });
    expect(runtime).toEqual({ execPath: 'C:\\R\\R-Tracker.exe', electron: true, packaged: true, appDir: 'C:\\R\\resources\\app' });
  });

  it('lance le nettoyage de la désinstallation comme le serveur MCP : le moteur Node de l’application, un script voisin', () => {
    const runtime = { execPath: String.raw`C:\Apps\R-Tracker\R-Tracker.exe`, electron: true, packaged: true, appDir: String.raw`C:\Apps\R-Tracker\resources\app` };
    expect(helperLaunch('cleanup.cjs', runtime)).toEqual({
      command: runtime.execPath,
      args: [join(runtime.appDir, 'cleanup.cjs')],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    });
    // AppImage : le dossier monté disparaît avec l'application, d'où la copie stable.
    const appImage = currentRuntime({ env: { APPIMAGE: '/home/a/R.AppImage', XDG_DATA_HOME: '/d' }, execPath: '/tmp/.mount_x/r-tracker', dirname: '/tmp/.mount_x/resources/app', electron: true, packaged: true, platform: 'linux' });
    expect(helperLaunch('cleanup.cjs', appImage)).toMatchObject({ command: '/home/a/R.AppImage', args: [join('/d', 'r-tracker', 'mcp', 'cleanup.cjs')] });
  });

  it('lance le serveur MCP du code source avec Electron en mode Node', () => {
    const runtime = { execPath: '/node_modules/electron/dist/electron', electron: true, packaged: false, appDir: '/build/desktop' };
    expect(mcpLaunch(databaseFile({}), runtime)).toEqual({
      command: runtime.execPath,
      args: [resolve(ROOT, 'bin', 'mcp.mjs')],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    });
  });

  describe('base d’une version précédente', () => {
    let dir = '';
    afterEach(() => rmSync(dir, { recursive: true, force: true }));
    const setup = (...names: string[]) => {
      dir = mkdtempSync(join(tmpdir(), 'r-tracker-legacy-'));
      for (const name of names) writeFileSync(join(dir, name), name);
      return { file: join(dir, 'r-tracker.db'), legacy: [join(dir, 'stage-tracker.db'), join(dir, 'stage.db')] };
    };

    it('reprend l’ancien fichier et ses fichiers de journal sous le nouveau nom', () => {
      const { file, legacy } = setup('stage.db', 'stage.db-wal', 'stage.db-shm', 'stage.db.v1.bak');
      expect(adoptLegacyDatabase(file, legacy)).toBe(legacy[1]);
      expect(readFileSync(file, 'utf8')).toBe('stage.db');
      expect(readFileSync(`${file}-wal`, 'utf8')).toBe('stage.db-wal');
      expect(readFileSync(`${file}-shm`, 'utf8')).toBe('stage.db-shm');
      expect(existsSync(legacy[1])).toBe(false);
      expect(existsSync(join(dir, 'stage.db.v1.bak'))).toBe(true);
    });

    it('préfère le nom le plus récent', () => {
      const { file, legacy } = setup('stage.db', 'stage-tracker.db');
      expect(adoptLegacyDatabase(file, legacy)).toBe(legacy[0]);
      expect(readFileSync(file, 'utf8')).toBe('stage-tracker.db');
      expect(existsSync(legacy[1])).toBe(true);
    });

    it('ne touche à rien quand la base attendue existe déjà ou qu’il n’y a rien à reprendre', () => {
      const { file, legacy } = setup('r-tracker.db', 'stage.db');
      expect(adoptLegacyDatabase(file, legacy)).toBeNull();
      expect(readFileSync(file, 'utf8')).toBe('r-tracker.db');
      expect(existsSync(legacy[1])).toBe(true);
      expect(adoptLegacyDatabase(join(dir, 'vide', 'r-tracker.db'), [join(dir, 'absent.db')])).toBeNull();
    });

    it('ne cherche les anciens noms que pour la base par défaut', () => {
      expect(adoptLegacyDatabase(':memory:')).toBeNull();
      const { legacy } = setup('stage.db');
      expect(adoptLegacyDatabase(join(dir, 'choisie.db'))).toBeNull();
      expect(existsSync(legacy[1])).toBe(true);
    });
  });
});

describe('application empaquetée en asar', () => {
  const base = { env: {}, execPath: '/opt/R-Tracker/r-tracker', electron: true, packaged: true, platform: 'linux' as const };

  it('annonce le chemin stable resources/app, où un relais charge le code vérifié', () => {
    expect(currentRuntime({ ...base, dirname: join('/opt/R-Tracker/resources', 'app.asar') }).appDir).toBe(join('/opt/R-Tracker/resources', 'app'));
  });

  it('laisse les autres dossiers tels quels', () => {
    for (const dirname of ['/projet/build/desktop', '/projet/app.asar.d/x']) {
      expect(currentRuntime({ ...base, dirname }).appDir).toBe(dirname);
    }
  });
});

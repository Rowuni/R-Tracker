import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKGROUND_FLAG, createAutostart } from './autostart';
import { createDesktop, every, type Uninstaller } from './desktop';
import { openDatabase } from './db';
import { createServices } from './services';
import { createUpdateChecker } from './services/updates';
import { cloudFolders } from './folders';
import { notificationCommand, windowsToastScript } from './notify';
import type { RemovalPlan } from './uninstall';

const NOTE = { title: 'Entretien à 14:00', body: `L'Oréal <R&D> "test"`, url: 'http://localhost:18742' };

describe('notifications du système', () => {
  it('Windows : les textes sont passés en base64, jamais dans le code du script', () => {
    // PowerShell traite aussi ‘ ’ ‚ ‛ comme des délimiteurs.
    const hostile = { ...NOTE, body: `Acme’;Write-Output PIRATE;‘ ‚ ‛ ' <b>` };
    const script = windowsToastScript(hostile);
    expect(script).not.toMatch(/Acme|PIRATE|Oréal/);
    for (const literal of script.match(/'[^']*'/g) ?? []) expect(literal).toMatch(/^'[A-Za-z0-9+/=]*'$|^'Stop'$|^'\{[^']+'$/);
    const xml = Buffer.from(script.match(/FromBase64String\('([^']+)'\)/)![1], 'base64').toString('utf8');
    expect(xml).toContain('<text>Acme’;Write-Output PIRATE;‘ ‚ ‛ &apos; &lt;b&gt;</text>');
    expect(xml).toContain('launch="http://localhost:18742"');
    const [command, args] = notificationCommand(hostile, 'win32')!;
    expect(command).toMatch(/powershell\.exe$/i);
    expect(Buffer.from(args.at(-1)!, 'base64').toString('utf16le')).toBe(script);
  });

  it('macOS et Linux : les textes sont des arguments, jamais du code', () => {
    const [mac, macArgs] = notificationCommand(NOTE, 'darwin')!;
    expect(mac).toBe('osascript');
    expect(macArgs.slice(-2)).toEqual([NOTE.title, NOTE.body]);
    expect(macArgs.filter((a) => a.includes('Oréal'))).toHaveLength(1);
    expect(notificationCommand(NOTE, 'linux')).toEqual([
      'notify-send',
      ['--app-name=R-Tracker', '--', 'Entretien à 14:00', `L'Oréal &lt;R&amp;D&gt; "test"`],
    ]);
    expect(notificationCommand(NOTE, 'aix')).toBeNull();
  });
});

describe('tâches régulières', () => {
  it('une erreur, même hors promesse, est journalisée sans arrêter les suivantes', async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let calls = 0;
    const timers = every('essai', () => {
      calls += 1;
      throw new Error('base occupée');
    }, 10, 100);
    await vi.advanceTimersByTimeAsync(210);
    expect(calls).toBe(3);
    expect(log).toHaveBeenCalledWith('[essai]', expect.any(Error));
    for (const timer of timers) clearTimeout(timer);
    log.mockRestore();
    vi.useRealTimers();
  });
});

describe('lancement à l’ouverture de session', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'r-tracker-home-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it('indisponible depuis le code source', () => {
    const autostart = createAutostart(false, { platform: 'linux', home, env: {} });
    expect(autostart.available).toBe(false);
    autostart.set(true);
    expect(autostart.enabled()).toBe(false);
  });

  it('Linux : entrée autostart qui lance l’exécutable en arrière-plan', () => {
    const autostart = createAutostart(true, { platform: 'linux', home, env: {}, execPath: '/opt/r tracker/r-tracker' });
    const file = join(home, '.config', 'autostart', 'r-tracker.desktop');
    autostart.set(true);
    expect(autostart.enabled()).toBe(true);
    expect(readFileSync(file, 'utf8')).toContain(`Exec="/opt/r tracker/r-tracker" ${BACKGROUND_FLAG}`);
    autostart.set(false);
    expect(existsSync(file)).toBe(false);
  });

  it('macOS : agent de lancement, réécrit si l’application a été déplacée', () => {
    const file = join(home, 'Library', 'LaunchAgents', 'io.github.r-tracker.plist');
    createAutostart(true, { platform: 'darwin', home, env: {}, execPath: '/Users/a/Downloads/r-tracker' }).set(true);
    createAutostart(true, { platform: 'darwin', home, env: {}, execPath: '/Applications/r-tracker' }).refresh();
    const plist = readFileSync(file, 'utf8');
    expect(plist).toContain('<string>/Applications/r-tracker</string>');
    expect(plist).toContain('<key>RunAtLoad</key>');
  });

  it('Windows : clé Run de l’utilisateur', () => {
    const calls: string[][] = [];
    let registered = false;
    const autostart = createAutostart(true, {
      platform: 'win32',
      execPath: 'C:\\Apps\\r-tracker.exe',
      run: (_command, args) => {
        calls.push(args);
        if (args[0] === 'add') registered = true;
        if (args[0] === 'delete') registered = false;
        return { status: args[0] === 'query' && !registered ? 1 : 0, stdout: '' };
      },
    });
    expect(autostart.enabled()).toBe(false);
    autostart.set(true);
    expect(autostart.enabled()).toBe(true);
    expect(calls.find((c) => c[0] === 'add')).toContain('"C:\\Apps\\r-tracker.exe" --background');
    autostart.set(false);
    expect(autostart.enabled()).toBe(false);
    expect(calls.filter((c) => c[0] === 'query')).toHaveLength(1);
  });

  it('Windows : une seule lecture du registre pour remettre l’entrée à jour', () => {
    const calls: string[][] = [];
    const autostart = createAutostart(true, {
      platform: 'win32',
      execPath: 'C:\\Nouveau\\r-tracker.exe',
      run: (_command, args) => {
        calls.push(args);
        return { status: 0, stdout: 'RTracker REG_SZ "C:\\Ancien\\r-tracker.exe" --background' };
      },
    });
    autostart.refresh();
    expect(calls.map((c) => c[0])).toEqual(['query', 'add']);
    expect(autostart.enabled()).toBe(true);
  });
});

describe('dossiers synchronisés', () => {
  it('Windows : OneDrive, Dropbox et Google Drive, sans doublon', () => {
    const present = new Set(['C:\\Users\\a\\OneDrive', 'C:\\Users\\a\\Dropbox', 'G:\\Mon Drive']);
    const found = cloudFolders({
      platform: 'win32',
      home: 'C:\\Users\\a',
      env: { OneDrive: 'C:\\Users\\a\\OneDrive', OneDriveConsumer: 'C:\\Users\\a\\OneDrive' },
      exists: (p) => present.has(p.replace(/\//g, '\\')),
    });
    expect(found.map((f) => f.label)).toEqual(['OneDrive', 'Dropbox', 'Google Drive']);
    expect(found[0]!.path).toMatch(/OneDrive[\\/]R-Tracker$/);
    // Chemins Windows quel que soit le système de la CI.
    expect(found[2]!.path).toBe('G:\\Mon Drive\\R-Tracker');
  });

  it('macOS : iCloud Drive et les dossiers de CloudStorage', () => {
    const home = '/Users/a';
    const found = cloudFolders({
      platform: 'darwin',
      home,
      env: {},
      exists: (p) => !p.includes('Dropbox') && !p.endsWith('Mon Drive') && !p.endsWith('Mi unidad') && !p.endsWith('Meine Ablage'),
      list: () => ['OneDrive-Personnel', 'GoogleDrive-a@example.com'],
    });
    expect(found.map((f) => f.label)).toEqual(['iCloud Drive', 'OneDrive', 'Google Drive']);
    expect(found[2]!.path).toBe('/Users/a/Library/CloudStorage/GoogleDrive-a@example.com/My Drive/R-Tracker');
  });

  it('rien quand aucun dossier n’existe', () => {
    expect(cloudFolders({ platform: 'linux', home: '/home/a', env: {}, exists: () => false })).toEqual([]);
  });
});

describe('tâches régulières', () => {
  it('l’arrêt fait une dernière copie : un autre ordinateur trouve les derniers changements', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-desktop-'));
    try {
      const services = createServices({ db: openDatabase(':memory:') });
      const desktop = createDesktop({
        services, dataFile: join(dir, 'r-tracker.db'), backupDir: join(dir, 'backups'), url: 'http://localhost:18742',
        packaged: false, send: async () => true, notificationsSupported: false, autostart: createAutostart(false),
        suggestions: () => [], openFolder: () => undefined,
        updates: createUpdateChecker({ settings: services.settings, current: '2.0.0', repo: 'exemple/stage', enabledByDefault: false, now: () => new Date(), fetch }),
      });
      const stop = desktop.start();
      services.applications.create({ company: 'Alpha' });
      stop();
      expect(desktop.autoBackup.status().files).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('journal des erreurs', () => {
  function desktopWith(errorLog: string | null, openFolder: (path: string) => void) {
    const services = createServices({ db: openDatabase(':memory:') });
    return createDesktop({
      services, dataFile: ':memory:', backupDir: null, url: '', packaged: true, send: async () => true,
      notificationsSupported: false, autostart: createAutostart(false), suggestions: () => [], openFolder, errorLog,
      updates: createUpdateChecker({ settings: services.settings, current: '2.0.0', repo: 'exemple/stage', enabledByDefault: false, now: () => new Date(), fetch }),
    });
  }

  it('ouvre le journal quand il existe', () => {
    const dir = mkdtempSync(join(tmpdir(), 'r-tracker-log-'));
    try {
      const file = join(dir, 'r-tracker.log');
      writeFileSync(file, 'ERROR boum\n');
      const open = vi.fn();
      const desktop = desktopWith(file, open);
      expect(desktop.status().errorLog).toBe(true);
      desktop.openErrorLog();
      expect(open).toHaveBeenCalledWith(file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('explique qu’il n’y a rien à ouvrir, plutôt qu’un fichier vide ou absent', () => {
    const open = vi.fn();
    expect(() => desktopWith(join(tmpdir(), 'absent-stage.log'), open).openErrorLog()).toThrow('Aucune erreur enregistrée');
    expect(desktopWith(null, open).status().errorLog).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('désinstallation', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-uninstall-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function desktopWith(uninstaller: Uninstaller | null, backupFolder?: string) {
    const services = createServices({ db: openDatabase(':memory:') });
    if (backupFolder) services.settings.setLocal('autoBackup', { enabled: true, dir: backupFolder, keep: 7 });
    return {
      services,
      desktop: createDesktop({
        services, dataFile: join(dir, 'r-tracker.db'), backupDir: join(dir, 'backups'), url: '', packaged: true, send: async () => true,
        notificationsSupported: false, autostart: createAutostart(false), suggestions: () => [], openFolder: () => undefined, uninstaller,
        updates: createUpdateChecker({ settings: services.settings, current: '2.0.0', repo: 'exemple/stage', enabledByDefault: false, now: () => new Date(), fetch }),
      }),
    };
  }

  const uninstaller = (over: Partial<Uninstaller> = {}): Uninstaller => ({ method: 'uninstaller', command: null, run: vi.fn(async () => undefined), ...over });

  it('n’est pas proposée hors de l’application installée', () => {
    expect(desktopWith(null).desktop.status().uninstall).toEqual({ available: false, method: null, command: null, dataFolder: dir, backupFolder: null, backupCopies: 0 });
    expect(() => desktopWith(null).desktop.uninstall({ deleteData: false, deleteBackups: false })).toThrow('La désinstallation n’est possible qu’avec l’application installée.');
  });

  it('annonce comment l’application se retire, et où sont les données', () => {
    expect(desktopWith(uninstaller()).desktop.status().uninstall).toMatchObject({ available: true, method: 'uninstaller', command: null, dataFolder: dir });
    expect(desktopWith(uninstaller({ method: 'package', command: 'sudo apt remove r-tracker' })).desktop.status().uninstall).toMatchObject({ method: 'package', command: 'sudo apt remove r-tracker' });
  });

  it('ne signale un dossier de sauvegarde que s’il est choisi hors du dossier des données, avec le nombre de copies de cet ordinateur', () => {
    const folder = join(dir, 'Cloud');
    mkdirSync(folder);
    expect(desktopWith(uninstaller()).desktop.status().uninstall.backupFolder).toBeNull();

    const { services, desktop } = desktopWith(uninstaller(), folder);
    services.applications.create({ company: 'Alpha' });
    desktop.autoBackup.run();
    writeFileSync(join(folder, 'r-tracker-2026-12-01.bbbbbb.json'), '{}');
    expect(desktop.status().uninstall).toMatchObject({ backupFolder: folder, backupCopies: 1 });
  });

  it('garde les données par défaut : rien n’est supprimé, seulement l’application', async () => {
    const run = vi.fn(async () => undefined);
    const started = desktopWith(uninstaller({ run })).desktop.uninstall({ deleteData: false, deleteBackups: true });
    expect(started).toMatchObject({ method: 'uninstaller', command: null });
    await started.run();
    expect(run).toHaveBeenCalledWith({ remove: [], removeIfEmpty: [] }, false);
  });

  it('supprime les données seulement après la confirmation tapée, comme « Tout supprimer »', async () => {
    const run = vi.fn(async () => undefined);
    const { desktop } = desktopWith(uninstaller({ run }));
    expect(() => desktop.uninstall({ deleteData: true, deleteBackups: false })).toThrow('Tapez SUPPRIMER pour supprimer aussi vos données.');
    expect(() => desktop.uninstall({ deleteData: true, deleteBackups: false, confirm: 'supprimer' })).toThrow('Tapez SUPPRIMER');
    expect(run).not.toHaveBeenCalled();

    await desktop.uninstall({ deleteData: true, deleteBackups: false, confirm: 'SUPPRIMER' }).run();
    const [plan, deleteData] = run.mock.calls[0] as unknown as [RemovalPlan, boolean];
    expect(deleteData).toBe(true);
    expect(plan.remove).toContain(join(dir, 'r-tracker.db'));
    expect(plan.removeIfEmpty).toEqual([join(dir, 'backups'), join(dir, 'mcp'), dir]);
  });

  it('ne supprime les copies du dossier choisi que si on le demande, et seulement celles de cet ordinateur', async () => {
    const folder = join(dir, 'Cloud');
    mkdirSync(folder);
    const run = vi.fn(async () => undefined);
    const { services, desktop } = desktopWith(uninstaller({ run }), folder);
    services.applications.create({ company: 'Alpha' });
    const own = desktop.autoBackup.run()!;
    const other = join(folder, 'r-tracker-2026-12-01.bbbbbb.json');
    writeFileSync(other, '{}');

    await desktop.uninstall({ deleteData: true, deleteBackups: false, confirm: 'SUPPRIMER' }).run();
    expect((run.mock.calls[0] as unknown as [RemovalPlan])[0].remove).not.toContain(join(folder, own.name));

    await desktop.uninstall({ deleteData: true, deleteBackups: true, confirm: 'SUPPRIMER' }).run();
    const plan = (run.mock.calls[1] as unknown as [RemovalPlan])[0];
    expect(plan.remove).toContain(join(folder, own.name));
    expect(plan.remove).not.toContain(other);
    expect(plan.removeIfEmpty).toEqual([folder, join(dir, 'backups'), join(dir, 'mcp'), dir]);
  });

  it('écrit une dernière copie à l’arrêt si on garde les données, pas si on les supprime : elle resterait après coup', () => {
    const folder = join(dir, 'Cloud');
    mkdirSync(folder);
    const keep = desktopWith(uninstaller(), folder);
    keep.services.applications.create({ company: 'Alpha' });
    const stopKeeping = keep.desktop.start();
    keep.desktop.uninstall({ deleteData: false, deleteBackups: false });
    stopKeeping();
    expect(readdirSync(folder)).toHaveLength(1);

    const erase = desktopWith(uninstaller(), join(dir, 'Cloud2'));
    mkdirSync(join(dir, 'Cloud2'));
    erase.services.applications.create({ company: 'Alpha' });
    const stopErasing = erase.desktop.start();
    erase.desktop.uninstall({ deleteData: true, deleteBackups: true, confirm: 'SUPPRIMER' });
    stopErasing();
    expect(readdirSync(join(dir, 'Cloud2'))).toEqual([]);
  });
});

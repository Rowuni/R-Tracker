import { describe, expect, it, vi } from 'vitest';
import { RuleError } from '../server/errors';
import { createUpdater, updatesInstallable, type UpdaterLike } from './updater';

function fakeUpdater(over: Partial<UpdaterLike> = {}) {
  const calls: string[] = [];
  const updater: UpdaterLike = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    allowDowngrade: false,
    allowPrerelease: true,
    disableDifferentialDownload: false,
    setFeedURL: (feed) => calls.push(feed.provider === 'generic' ? feed.url : `github ${feed.owner}/${feed.repo}`),
    checkForUpdates: async () => {
      calls.push('check');
      return { updateInfo: { version: '2.4.0' } };
    },
    downloadUpdate: async () => {
      calls.push('download');
      return [];
    },
    quitAndInstall: (silent, runAfter) => calls.push(`install ${silent} ${runAfter}`),
    ...over,
  };
  return { updater, calls };
}

describe('installation des mises à jour', () => {
  it('ne télécharge qu’à la demande et n’installe rien en quittant', () => {
    const { updater } = fakeUpdater();
    createUpdater(updater, true);
    expect(updater.autoDownload).toBe(false);
    expect(updater.autoInstallOnAppQuit).toBe(false);
  });

  it('télécharge la version annoncée, puis l’installe en redémarrant', async () => {
    const { updater, calls } = fakeUpdater();
    const installer = createUpdater(updater, true);
    expect(installer.supported).toBe(true);
    expect(await installer.install('2.4.0')).toEqual({ version: '2.4.0' });
    expect(calls).toEqual(['check', 'download']);
    expect(installer.apply()).toBe(true);
    expect(calls.at(-1)).toBe('install true true');
  });

  it('prend une version expérimentale à son étiquette, puis revient aux versions publiées', async () => {
    const { updater, calls } = fakeUpdater();
    const installer = createUpdater(updater, true, 'exemple/stage');
    expect(updater).toMatchObject({ allowDowngrade: true, allowPrerelease: false });
    await installer.install('2.4.0', 'beta-0123-2.4.0');
    expect(updater.disableDifferentialDownload).toBe(true);
    await installer.install('2.4.0');
    expect(updater.disableDifferentialDownload).toBe(false);
    expect(calls).toEqual(['https://github.com/exemple/stage/releases/download/beta-0123-2.4.0', 'check', 'download', 'github exemple/stage', 'check', 'download']);
  });

  it('refuse une version qui n’est plus celle publiée', async () => {
    const { updater, calls } = fakeUpdater();
    const installer = createUpdater(updater, true);
    await expect(installer.install('2.3.9')).rejects.toThrow(RuleError);
    expect(calls).toEqual(['check']);
    expect(installer.apply()).toBe(false);
    expect(calls).toEqual(['check']);
  });

  it('signale un téléchargement impossible, le note dans le journal et permet de réessayer', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    const { updater } = fakeUpdater({
      downloadUpdate: async () => {
        if (fail) throw new Error('ENOTFOUND github.com');
        return [];
      },
    });
    const installer = createUpdater(updater, true);
    await expect(installer.install('2.4.0')).rejects.toThrow('Téléchargement impossible : êtes-vous connecté à Internet ?');
    expect(logged).toHaveBeenCalledWith('[mise à jour]', expect.any(Error));
    logged.mockRestore();
    fail = false;
    await expect(installer.install('2.4.0')).resolves.toEqual({ version: '2.4.0' });
  });

  it('refuse deux installations en même temps', async () => {
    let finish = () => undefined as void;
    const { updater } = fakeUpdater({ downloadUpdate: () => new Promise((done) => (finish = () => done([]))) });
    const installer = createUpdater(updater, true);
    const first = installer.install('2.4.0');
    await expect(installer.install('2.4.0')).rejects.toThrow('Une installation est déjà en cours.');
    await Promise.resolve();
    finish();
    await expect(first).resolves.toEqual({ version: '2.4.0' });
  });

  it('ne fait rien là où l’installation automatique est impossible', async () => {
    const { updater, calls } = fakeUpdater();
    const installer = createUpdater(updater, false);
    expect(installer.supported).toBe(false);
    await expect(installer.install('2.4.0')).rejects.toThrow(RuleError);
    installer.apply();
    expect(calls).toEqual([]);
  });

  it('installe seule sous Windows et avec l’AppImage Linux, pas avec une application macOS non signée', () => {
    expect(updatesInstallable({ packaged: true, platform: 'win32', env: {} })).toBe(true);
    expect(updatesInstallable({ packaged: true, platform: 'linux', env: { APPIMAGE: '/home/a/R-Tracker.AppImage' } })).toBe(true);
    expect(updatesInstallable({ packaged: true, platform: 'linux', env: {} })).toBe(false);
    expect(updatesInstallable({ packaged: true, platform: 'darwin', env: {} })).toBe(false);
    expect(updatesInstallable({ packaged: false, platform: 'win32', env: {} })).toBe(false);
  });
});

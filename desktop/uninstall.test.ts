import { describe, expect, it } from 'vitest';
import { removalFor } from './uninstall';

const base = { packaged: true, appImage: undefined, exists: () => true };

describe('retirer l’application', () => {
  it('Windows : le programme de désinstallation à côté de l’exécutable', () => {
    const execPath = String.raw`C:\Users\a\AppData\Local\Programs\R-Tracker\R-Tracker.exe`;
    expect(removalFor({ ...base, platform: 'win32', execPath })).toEqual({
      method: 'uninstaller',
      program: String.raw`C:\Users\a\AppData\Local\Programs\R-Tracker\Uninstall R-Tracker.exe`,
    });
  });

  it('Windows : rien sans programme de désinstallation (dossier décompressé, essai)', () => {
    expect(removalFor({ ...base, platform: 'win32', execPath: String.raw`D:\release\win-unpacked\R-Tracker.exe`, exists: () => false })).toBeNull();
  });

  it('macOS : l’application .app, mise à la corbeille', () => {
    expect(removalFor({ ...base, platform: 'darwin', execPath: '/Applications/R-Tracker.app/Contents/MacOS/R-Tracker' })).toEqual({
      method: 'trash',
      path: '/Applications/R-Tracker.app',
    });
  });

  it('macOS : rien hors d’un paquet .app', () => {
    expect(removalFor({ ...base, platform: 'darwin', execPath: '/usr/local/bin/electron' })).toBeNull();
  });

  it('Linux : le fichier AppImage, mis à la corbeille', () => {
    expect(removalFor({ ...base, platform: 'linux', execPath: '/tmp/.mount_R-TrabC12/r-tracker', appImage: '/home/a/R-Tracker-x86_64.AppImage' })).toEqual({
      method: 'trash',
      path: '/home/a/R-Tracker-x86_64.AppImage',
    });
  });

  it('Linux : le paquet .deb se retire avec le gestionnaire de paquets, qui demande des droits', () => {
    expect(removalFor({ ...base, platform: 'linux', execPath: '/opt/R-Tracker/r-tracker' })).toEqual({
      method: 'package',
      command: 'sudo apt remove r-tracker',
    });
  });

  it('rien tant que l’application n’est pas installée (code source, npm run desktop)', () => {
    for (const platform of ['win32', 'darwin', 'linux'] as const) {
      expect(removalFor({ ...base, platform, packaged: false, execPath: '/x/Electron.app/Contents/MacOS/Electron', appImage: '/x.AppImage' })).toBeNull();
    }
  });
});

import { describe, expect, it, vi } from 'vitest';
import { isNetworkPath } from './network-path';

const local = (path: string) => path;

describe('dossier sur le réseau', () => {
  it('reconnaît un partage Windows à son écriture, sans jamais le contacter', () => {
    const realpath = vi.fn(local);
    for (const path of [String.raw`\\serveur\partage\R-Tracker`, '//serveur/partage', String.raw`\\?\UNC\serveur\partage`, String.raw`\\10.0.0.5\c$`]) {
      expect(isNetworkPath(path, 'win32', realpath)).toBe(true);
    }
    expect(realpath).not.toHaveBeenCalled();
  });

  it('reconnaît un lecteur réseau à sa destination, même pour un dossier pas encore créé', () => {
    const realpath = (path: string) => {
      if (path !== 'Z:\\') throw Object.assign(new Error('absent'), { code: 'ENOENT' });
      return String.raw`\\nas\documents`;
    };
    expect(isNetworkPath(String.raw`Z:\Sauvegardes\R-Tracker`, 'win32', realpath)).toBe(true);
  });

  it('laisse passer les disques locaux', () => {
    expect(isNetworkPath(String.raw`C:\Users\a\OneDrive\R-Tracker`, 'win32', local)).toBe(false);
    expect(isNetworkPath(String.raw`D:\absent`, 'win32', () => {
      throw new Error('lecteur absent');
    })).toBe(false);
    expect(isNetworkPath('/home/a/Nextcloud', 'linux', local)).toBe(false);
  });
});

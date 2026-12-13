import { describe, expect, it } from 'vitest';
import { expectedHash, sha256, untarFile, unzipFile } from './release-archive';
import { tarGz, zip } from './release-archive.fixtures';

const PROGRAM = Buffer.from('MZ programme de test '.repeat(500));

describe('archives des versions publiées', () => {
  it('lit l’exécutable d’une archive zip, compressé ou non', () => {
    expect(unzipFile(zip([{ name: 'r-tracker.exe', data: PROGRAM }]), 'r-tracker.exe').equals(PROGRAM)).toBe(true);
    const archive = zip([
      { name: 'LISEZMOI.txt', data: Buffer.from('bonjour'), method: 0 },
      { name: '.\\r-tracker.exe', data: PROGRAM, method: 0 },
    ]);
    expect(unzipFile(archive, 'r-tracker.exe').equals(PROGRAM)).toBe(true);
  });

  it('refuse une archive zip sans le programme, abîmée ou tronquée', () => {
    expect(() => unzipFile(zip([{ name: 'autre.exe', data: PROGRAM }]), 'r-tracker.exe')).toThrow(/absent/);
    expect(() => unzipFile(Buffer.alloc(100), 'r-tracker.exe')).toThrow(/illisible/);
    const whole = zip([{ name: 'r-tracker.exe', data: PROGRAM, method: 0 }]);
    const cut = Buffer.concat([whole.subarray(0, 60), whole.subarray(whole.length - 68)]);
    cut.writeUInt32LE(60, cut.length - 6); // le répertoire central suit les 60 premiers octets
    expect(() => unzipFile(cut, 'r-tracker.exe')).toThrow();
  });

  it('lit l’exécutable d’une archive tar.gz, après les en-têtes étendus et les fichiers de macOS', () => {
    expect(untarFile(tarGz([{ name: 'r-tracker', data: PROGRAM }]), 'r-tracker').equals(PROGRAM)).toBe(true);
    const archive = tarGz([
      { name: './._r-tracker', data: Buffer.from('attributs') },
      { name: 'PaxHeader/r-tracker', data: Buffer.from('22 path=./r-tracker\n'), type: 'x' },
      { name: 'r-tracker-tronque', data: PROGRAM },
    ]);
    expect(untarFile(archive, 'r-tracker').equals(PROGRAM)).toBe(true);
  });

  it('refuse une archive tar.gz sans le programme', () => {
    expect(() => untarFile(tarGz([{ name: 'r-tracker.txt', data: PROGRAM }]), 'r-tracker')).toThrow(/absent/);
    expect(() => untarFile(Buffer.from('pas une archive'), 'r-tracker')).toThrow();
  });

  it('trouve l’empreinte publiée d’un fichier', () => {
    const sums = `${'a'.repeat(64)}  r-tracker-extension.zip\n${'B'.repeat(64)} *r-tracker-windows-x64.zip\r\n`;
    expect(expectedHash(sums, 'r-tracker-windows-x64.zip')).toBe('b'.repeat(64));
    expect(expectedHash(sums, 'r-tracker-linux-x64.tar.gz')).toBeNull();
    expect(sha256(Buffer.from('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

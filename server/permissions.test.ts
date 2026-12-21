import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from './db';
import { createServices } from './services';
import { createAutoBackup } from './services/auto-backup';
import { captureErrors } from './error-log';

const mode = (path: string) => statSync(path).mode & 0o777;
const posix = process.platform !== 'win32';

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'r-tracker-mode-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

describe('fichiers de données', () => {
  it.runIf(posix)('la base et le dossier qu’elle crée ne sont lisibles que par leur propriétaire', () => {
    const file = join(dir, 'donnees', 'r-tracker.db');
    const db = openDatabase(file);
    expect(mode(join(dir, 'donnees'))).toBe(0o700);
    for (const suffix of ['', '-wal', '-shm']) expect(mode(file + suffix)).toBe(0o600);
    db.close();
  });

  it.runIf(posix)('une base d’une version précédente est resserrée à l’ouverture', () => {
    const file = join(dir, 'r-tracker.db');
    openDatabase(file).close();
    chmodSync(file, 0o644);
    openDatabase(file).close();
    expect(mode(file)).toBe(0o600);
  });

  it.runIf(posix)('le journal aussi', () => {
    const file = join(dir, 'r-tracker.log');
    const restore = captureErrors(file, { target: { error: () => undefined, warn: () => undefined } });
    expect(restore).toBeTypeOf('function');
    writeFileSync(join(dir, 'ancien.log'), 'x', { mode: 0o644 });
    captureErrors(join(dir, 'ancien.log'), { target: { error: () => undefined, warn: () => undefined } })();
    restore();
    expect(mode(join(dir, 'ancien.log'))).toBe(0o600);
  });
});

describe('copies faites avant un changement de format', () => {
  const DAY = 24 * 60 * 60_000;
  const aged = (name: string, days: number) => {
    const path = join(dir, name);
    writeFileSync(path, 'copie');
    const then = new Date(Date.now() - days * DAY);
    utimesSync(path, then, then);
    return path;
  };

  it('sont effacées au bout de 30 jours, sans toucher au reste', () => {
    const file = join(dir, 'r-tracker.db');
    const old = aged('r-tracker.db.v3.bak', 31);
    const recent = aged('r-tracker.db.v4.bak', 5);
    const others = [aged('autre.db.v3.bak', 90), aged('r-tracker.db.bak', 90), aged('notes.v1.bak', 90)];
    openDatabase(file).close();
    expect(existsSync(old)).toBe(false);
    for (const path of [recent, ...others]) expect(existsSync(path)).toBe(true);
  });
});

describe('fichiers d’une version précédente', () => {
  it.runIf(posix)('journal tourné, copies de format et sauvegardes sont resserrés au démarrage', () => {
    const backups = join(dir, 'backups');
    mkdirSync(backups, { mode: 0o755 });
    const files = [join(dir, 'r-tracker.log.1'), join(dir, 'r-tracker.db.v3.bak'), join(backups, 'r-tracker-2026-12-01.json')];
    for (const file of files) {
      writeFileSync(file, '{}');
      chmodSync(file, 0o644);
    }
    captureErrors(join(dir, 'r-tracker.log'), { target: { error: () => undefined, warn: () => undefined } })();
    const db = openDatabase(join(dir, 'r-tracker.db'));
    const services = createServices({ db });
    createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: backups, now: () => new Date() }).restrictExisting();
    db.close();
    for (const file of files) expect(mode(file)).toBe(0o600);
    expect(mode(backups)).toBe(0o700);
  });
});

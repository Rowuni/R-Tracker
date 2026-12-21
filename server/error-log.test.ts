import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureErrors, redact } from './error-log';

describe('captureErrors', () => {
  let dir: string;
  let file: string;
  const target = { error: vi.fn(), warn: vi.fn() };
  const proc = new EventEmitter();
  const now = () => new Date('2026-12-10T08:00:00.000Z');

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stage-log-'));
    file = join(dir, 'sous-dossier', 'r-tracker.log');
    target.error.mockReset();
    target.warn.mockReset();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('recopie erreurs et avertissements dans le fichier, sans les retirer de la console', () => {
    const restore = captureErrors(file, { target, proc, now });
    target.error('[api] Erreur inattendue :', new Error('boum'));
    target.warn('attention %s', 'disque');
    restore();

    const log = readFileSync(file, 'utf8');
    expect(log).toContain('2026-12-10T08:00:00.000Z ERROR [api] Erreur inattendue : Error: boum');
    expect(log).toContain('2026-12-10T08:00:00.000Z WARN attention disque');
  });

  it('appelle toujours la console d’origine', () => {
    const original = target.error;
    const restore = captureErrors(file, { target, proc, now });
    target.error('message');
    restore();
    expect(original).toHaveBeenCalledWith('message');
  });

  it('enregistre un plantage sans changer la façon dont Node le traite', () => {
    const restore = captureErrors(file, { target, proc, now });
    proc.emit('uncaughtExceptionMonitor', new Error('fatale'), 'uncaughtException');
    restore();
    expect(readFileSync(file, 'utf8')).toContain('FATAL uncaughtException Error: fatale');
    expect(proc.listenerCount('uncaughtExceptionMonitor')).toBe(0);
  });

  it('garde deux fichiers au plus : le plus ancien est remplacé', () => {
    const restore = captureErrors(file, { target, proc, now, maxBytes: 100 });
    target.error('a'.repeat(80));
    target.error('b'.repeat(80));
    target.error('c'.repeat(80));
    restore();
    expect(readFileSync(file, 'utf8')).toContain('c'.repeat(80));
    expect(readFileSync(`${file}.1`, 'utf8')).toContain('b'.repeat(80));
    expect(readFileSync(`${file}.1`, 'utf8')).not.toContain('a'.repeat(80));
  });

  it('reprend la taille d’un journal existant au démarrage', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'x'.repeat(150));
    const restore = captureErrors(file, { target, proc, now, maxBytes: 100 });
    target.error('nouveau');
    restore();
    expect(readFileSync(file, 'utf8')).not.toContain('x');
    expect(existsSync(`${file}.1`)).toBe(true);
  });

  it('ne fait jamais échouer l’appel si le fichier ne peut pas être écrit', () => {
    const restore = captureErrors(join(dir, '\0invalide', 'x.log'), { target, proc, now });
    expect(() => target.error('message')).not.toThrow();
    restore();
  });
});

describe('redact', () => {
  it('masque les adresses e-mail et le dossier personnel', () => {
    expect(redact('échec pour marie.durand@acme.example dans /home/marie/data/r.db', '/home/marie'))
      .toBe('échec pour <e-mail> dans ~/data/r.db');
    expect(redact('at C:\\Users\\marie\\app.js', 'C:\\Users\\marie')).toBe('at ~\\app.js');
    expect(redact('rien à masquer', '/')).toBe('rien à masquer');
  });
});

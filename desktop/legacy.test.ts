import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { removeLegacyWeb } from './legacy';

describe('restes de l’exécutable 2.2 et antérieurs', () => {
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'r-tracker-legacy-web-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('efface l’interface qu’il extrayait à côté des données', () => {
    mkdirSync(join(dir, 'web', 'assets'), { recursive: true });
    writeFileSync(join(dir, 'web', '.version'), '2.2.0-abcdef123456');
    writeFileSync(join(dir, 'web', 'assets', 'index.js'), '');
    writeFileSync(join(dir, 'r-tracker.db'), '');
    expect(removeLegacyWeb(dir)).toBe(true);
    expect(existsSync(join(dir, 'web'))).toBe(false);
    expect(existsSync(join(dir, 'r-tracker.db'))).toBe(true);
  });

  it('ne touche pas à un dossier « web » qui ne vient pas de lui', () => {
    mkdirSync(join(dir, 'web'));
    writeFileSync(join(dir, 'web', 'notes.txt'), 'à garder');
    expect(removeLegacyWeb(dir)).toBe(false);
    expect(existsSync(join(dir, 'web', 'notes.txt'))).toBe(true);
    expect(removeLegacyWeb(join(dir, 'absent'))).toBe(false);
  });
});

import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decodePlan, encodePlan, fileDeps, runCleanup, type CleanupDeps, type CleanupPlan } from './cleanup';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'r-tracker-cleanup-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const plan = (over: Partial<CleanupPlan> = {}): CleanupPlan => ({
  pid: 4242,
  remove: [join(dir, 'r-tracker.db'), join(dir, 'electron')],
  removeIfEmpty: [dir],
  then: null,
  ...over,
});

/** Journal des appels, dans l'ordre : l'ordre est ce qui compte ici. */
function fakeDeps(over: Partial<CleanupDeps> = {}) {
  const calls: string[] = [];
  const deps: CleanupDeps = {
    alive: () => false,
    sleep: async () => undefined,
    remove: (path) => void calls.push(`remove ${path}`),
    removeIfEmpty: (path) => void calls.push(`rmdir ${path}`),
    launch: (command, args) => void calls.push(`launch ${command} ${args.join(' ')}`),
    ...over,
  };
  return { deps, calls };
}

describe('nettoyage après l’arrêt', () => {
  it('supprime les fichiers, puis les dossiers vides, puis lance la désinstallation', async () => {
    const { deps, calls } = fakeDeps();
    const result = await runCleanup(plan({ then: { command: 'Uninstall.exe', args: ['/S'] } }), deps);
    expect(calls).toEqual([
      `remove ${join(dir, 'r-tracker.db')}`,
      `remove ${join(dir, 'electron')}`,
      `rmdir ${dir}`,
      'launch Uninstall.exe /S',
    ]);
    expect(result.failed).toEqual([]);
  });

  it('attend la fin de R-Tracker avant de supprimer quoi que ce soit', async () => {
    let checks = 0;
    const { deps, calls } = fakeDeps({ alive: () => ++checks < 4 });
    await runCleanup(plan(), deps);
    expect(checks).toBe(4);
    expect(calls[0]).toBe(`remove ${join(dir, 'r-tracker.db')}`);
  });

  it('cesse d’attendre au bout du délai, et nettoie quand même', async () => {
    let waited = 0;
    const { deps, calls } = fakeDeps({ alive: () => true, sleep: async (ms) => void (waited += ms) });
    await runCleanup(plan(), deps, { waitMs: 1000, stepMs: 250 });
    expect(waited).toBe(1000);
    expect(calls).toHaveLength(3);
  });

  it('un fichier qui résiste n’empêche ni les autres suppressions ni la désinstallation', async () => {
    const { deps, calls } = fakeDeps({
      remove: (path) => {
        if (path.endsWith('.db')) throw new Error('EBUSY');
        calls.push(`remove ${path}`);
      },
    });
    const result = await runCleanup(plan({ then: { command: 'Uninstall.exe', args: [] } }), deps);
    expect(result.failed).toEqual([join(dir, 'r-tracker.db')]);
    expect(calls).toContain(`remove ${join(dir, 'electron')}`);
    expect(calls.at(-1)).toBe('launch Uninstall.exe ');
  });

  it('ne lance rien quand aucun programme n’est prévu', async () => {
    const { deps, calls } = fakeDeps();
    await runCleanup(plan({ then: null }), deps);
    expect(calls.some((call) => call.startsWith('launch'))).toBe(false);
  });
});

describe('suppression réelle', () => {
  it('supprime fichiers et dossiers, ignore ce qui n’existe pas, garde un dossier non vide', () => {
    const deps = fileDeps();
    writeFileSync(join(dir, 'r-tracker.db'), 'x');
    mkdirSync(join(dir, 'electron', 'Cache'), { recursive: true });
    writeFileSync(join(dir, 'electron', 'Cache', 'a'), 'x');
    writeFileSync(join(dir, 'mes-notes.txt'), 'à moi');

    for (const path of [join(dir, 'r-tracker.db'), join(dir, 'electron'), join(dir, 'absent')]) deps.remove(path);
    deps.removeIfEmpty(dir);

    expect(readdirSync(dir)).toEqual(['mes-notes.txt']);

    rmSync(join(dir, 'mes-notes.txt'));
    deps.removeIfEmpty(dir);
    expect(existsSync(dir)).toBe(false);
    deps.removeIfEmpty(dir);
  });

  it('reconnaît un processus qui tourne, et un qui n’existe plus', () => {
    expect(fileDeps().alive(process.pid)).toBe(true);
    expect(fileDeps().alive(2 ** 30 + 1)).toBe(false);
  });
});

describe('plan transmis au programme de nettoyage', () => {
  it('passe d’un processus à l’autre sans perte, quels que soient les caractères du chemin', () => {
    const original = plan({ remove: [join(dir, 'Clément "D" & Cie', 'r-tracker.db')], then: { command: join(dir, 'Program Files', 'x.exe'), args: ['/S', '--delete-app-data'] } });
    expect(decodePlan(encodePlan(original))).toEqual(original);
  });

  it('refuse un plan mal formé ou qui vise autre chose qu’un chemin complet', () => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    expect(() => decodePlan('pas du base64 ni du json')).toThrow();
    expect(() => decodePlan(encode({ pid: 1 }))).toThrow();
    expect(() => decodePlan(encode(plan({ remove: ['relatif/chemin'] })))).toThrow(/chemin complet/i);
    expect(() => decodePlan(encode(plan({ remove: [process.platform === 'win32' ? 'C:\\' : '/'] })))).toThrow(/racine/i);
    expect(() => decodePlan(encode(plan({ removeIfEmpty: [''] })))).toThrow();
  });
});

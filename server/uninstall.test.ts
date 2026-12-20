import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { removalPlan } from './uninstall';

const DIR = join('C:', 'Users', 'a', 'AppData', 'Roaming', 'R-Tracker');
const FILE = join(DIR, 'r-tracker.db');
const BACKUPS = join(DIR, 'backups');
const MCP = join(DIR, 'mcp');
const NONE = { ownBackups: [], backupFolder: null, deleteBackups: false };

/** Contenu des dossiers, vu par removalPlan. */
const folders = (content: Record<string, string[]>) => (dir: string) => content[dir] ?? [];

describe('plan de suppression des données', () => {
  it('ne supprime rien quand les données sont gardées', () => {
    expect(removalPlan({ dataFile: FILE, deleteData: false, ...NONE })).toEqual({ remove: [], removeIfEmpty: [] });
  });

  it('ne supprime rien d’une base en mémoire', () => {
    expect(removalPlan({ dataFile: ':memory:', deleteData: true, ...NONE })).toEqual({ remove: [], removeIfEmpty: [] });
  });

  it('nomme chaque fichier de R-Tracker, dossiers des sauvegardes et du serveur MCP compris', () => {
    const plan = removalPlan({
      dataFile: FILE, deleteData: true, ...NONE,
      list: folders({
        [DIR]: ['r-tracker.db', 'r-tracker.db-wal', 'r-tracker.db.v3.bak', 'r-tracker.db.v10.bak', 'mes-notes.txt', 'r-tracker.db.vx.bak'],
        [BACKUPS]: ['r-tracker-2026-12-09.aaaaaa.json', 'r-tracker-2026-12-01_10-00.json', 'mes-notes.json', '.r-tracker-write-test'],
      }),
    });
    expect(plan.remove).toEqual([
      FILE, `${FILE}-wal`, `${FILE}-shm`,
      `${FILE}.v3.bak`, `${FILE}.v10.bak`,
      join(DIR, 'r-tracker.log'), join(DIR, 'r-tracker.log.1'),
      join(BACKUPS, 'r-tracker-2026-12-09.aaaaaa.json'), join(BACKUPS, 'r-tracker-2026-12-01_10-00.json'), join(BACKUPS, '.r-tracker-write-test'),
      join(MCP, 'mcp.cjs'), join(MCP, 'cleanup.cjs'),
      join(DIR, 'electron'),
    ]);
    // Les dossiers ne partent que vides : celui des sauvegardes ou « mcp » peut déjà servir à autre chose.
    expect(plan.removeIfEmpty).toEqual([BACKUPS, MCP, DIR]);
  });

  it('ne vise jamais un dossier d’autrui : STAGE_DB peut désigner un dossier qui sert à autre chose', () => {
    const plan = removalPlan({
      dataFile: FILE, deleteData: true, ...NONE,
      list: folders({ [BACKUPS]: ['facture.pdf'], [MCP]: ['mon-serveur.js'] }),
    });
    expect(plan.remove).not.toContain(DIR);
    expect(plan.remove).not.toContain(BACKUPS);
    expect(plan.remove).not.toContain(MCP);
    expect(plan.remove.join('\n')).not.toMatch(/facture|mon-serveur/);
  });

  it('supprime les copies de cet ordinateur dans un dossier choisi, seulement si on le demande', () => {
    const folder = join('C:', 'Users', 'a', 'OneDrive', 'R-Tracker');
    const copies = [join(folder, 'r-tracker-2026-12-09.aaaaaa.json')];
    const base = { dataFile: FILE, deleteData: true, ownBackups: copies, backupFolder: folder, list: folders({}) };

    const kept = removalPlan({ ...base, deleteBackups: false });
    expect(kept.remove).not.toContain(copies[0]);
    expect(kept.removeIfEmpty).not.toContain(folder);

    const removed = removalPlan({ ...base, deleteBackups: true });
    expect(removed.remove).toContain(copies[0]);
    // Le dossier choisi est retiré avant celui des données, et seulement vide.
    expect(removed.removeIfEmpty).toEqual([folder, BACKUPS, MCP, DIR]);
  });

  it('ne touche pas au dossier choisi quand les données sont gardées', () => {
    const folder = join('C:', 'Users', 'a', 'OneDrive', 'R-Tracker');
    const plan = removalPlan({ dataFile: FILE, deleteData: false, ownBackups: [join(folder, 'r-tracker-2026-12-09.aaaaaa.json')], backupFolder: folder, deleteBackups: true });
    expect(plan).toEqual({ remove: [], removeIfEmpty: [] });
  });
});

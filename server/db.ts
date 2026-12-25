import { closeSync, existsSync, mkdirSync, openSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_COLUMNS, LEGACY_COLUMNS, type PipelineColumn } from '../shared/pipeline';
import { DEFAULT_SEARCH_ID, DEFAULT_SEARCH_NAME } from '../shared/searches';
import { PRIVATE_FILE, PRIVATE_FOLDER, restrict } from './permissions';
import { VERSION } from './version';

export type Db = DatabaseSync;

/** Réglage : version de R-Tracker qui a créé la base. Absent jusqu'à la 3.0.0. */
export const CREATED_WITH_KEY = 'createdWith';

type Migration = string | ((db: Db) => void);

/** Index + 1 = PRAGMA user_version. Ne jamais modifier une migration publiée. */
const MIGRATIONS: readonly Migration[] = [
  `
  CREATE TABLE applications (
    id TEXT PRIMARY KEY,
    company TEXT NOT NULL,
    position TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    work_mode TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    contact_name TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    salary TEXT NOT NULL DEFAULT '',
    duration TEXT NOT NULL DEFAULT '',
    start_date TEXT,
    applied_at TEXT,
    next_action_at TEXT,
    next_action TEXT NOT NULL DEFAULT '',
    interest INTEGER NOT NULL DEFAULT 3,
    tags TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_applications_status ON applications(status);

  CREATE TABLE events (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    date TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    from_status TEXT,
    to_status TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_events_application ON events(application_id);
  CREATE INDEX idx_events_date ON events(date);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // « Relancée » devient un événement, la candidature repasse en « Postulée ».
  `
  UPDATE events SET type = 'follow_up', title = 'Relance', from_status = NULL, to_status = NULL
    WHERE type = 'status_change' AND to_status = 'follow_up';
  UPDATE events SET from_status = 'applied' WHERE from_status = 'follow_up';
  UPDATE applications SET status = 'applied' WHERE status = 'follow_up';
  `,
  createPipelineColumns,
  // « Rejetée » devient « Refusée », sauf si elle a été renommée.
  `
  UPDATE pipeline_columns SET label = 'Refusée' WHERE id = 'rejected' AND label = 'Rejetée';
  UPDATE pipeline_columns SET description = 'Refus de l’entreprise, ou offre écartée'
    WHERE id = 'rejected' AND description = 'Réponse négative';
  `,
  (db) => addColumn(db, 'applications', 'deadline', 'TEXT'),
  createSearches,
  addWithdrawnColumn,
  createNotebook,
];

/** Une colonne supprimée par l'utilisateur reste archivée. */
function addWithdrawnColumn(db: Db): void {
  const column = DEFAULT_COLUMNS.find((c) => c.id === 'withdrawn') as PipelineColumn;
  const { last } = db.prepare('SELECT MAX(position) AS last FROM pipeline_columns').get() as { last: number | null };
  db.prepare(
    'INSERT OR IGNORE INTO pipeline_columns (id, label, description, tone, phase, position) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(column.id, column.label, column.description, column.tone, column.phase, (last ?? -1) + 1);
  db.prepare("UPDATE pipeline_columns SET description = ? WHERE id = 'rejected' AND description = ?")
    .run('Refus de l’entreprise', 'Refus de l’entreprise, ou offre écartée');
}

/** Carnet d'entretien, contacts et réponses toutes prêtes. */
function createNotebook(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS debriefs (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      date TEXT NOT NULL,
      questions TEXT NOT NULL DEFAULT '',
      salary TEXT NOT NULL DEFAULT '',
      feeling INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      answer_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_debriefs_application ON debriefs(application_id);

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      last_contact_at TEXT,
      next_contact_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS contact_applications (
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      PRIMARY KEY (contact_id, application_id)
    );
    CREATE INDEX IF NOT EXISTS idx_contact_applications ON contact_applications(application_id);

    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      text TEXT NOT NULL,
      position INTEGER NOT NULL
    );
  `);
}

/** Une migration peut être rejouée. */
function addColumn(db: Db, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function createSearches(db: Db): void {
  db.exec(`CREATE TABLE IF NOT EXISTS searches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    profile TEXT,
    created_at TEXT NOT NULL,
    archived_at TEXT
  )`);
  const stored = db.prepare("SELECT value FROM settings WHERE key = 'searchProfile'").get() as { value: string } | undefined;
  db.prepare('INSERT OR IGNORE INTO searches (id, name, profile, created_at) VALUES (?, ?, ?, ?)')
    .run(DEFAULT_SEARCH_ID, DEFAULT_SEARCH_NAME, stored?.value ?? null, new Date().toISOString());
  db.exec("DELETE FROM settings WHERE key = 'searchProfile'");
  addColumn(db, 'applications', 'search_id', `TEXT NOT NULL DEFAULT '${DEFAULT_SEARCH_ID}'`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_applications_search ON applications(search_id)');
}

/** Statuts en dur → colonnes ; une base existante garde toutes les anciennes. */
function createPipelineColumns(db: Db): void {
  db.exec(`
    CREATE TABLE pipeline_columns (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      tone TEXT NOT NULL,
      phase TEXT NOT NULL,
      position INTEGER NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0
    );
  `);
  const insert = db.prepare(
    'INSERT INTO pipeline_columns (id, label, description, tone, phase, position) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM applications').get() as { n: number };
  const columns = n > 0 ? LEGACY_COLUMNS : DEFAULT_COLUMNS;
  for (const c of columns) insert.run(c.id, c.label, c.description, c.tone, c.phase, c.position);
}

function schemaVersion(db: Db): number {
  return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

function backupBeforeMigration(db: Db, file: string): void {
  const version = schemaVersion(db);
  if (file === ':memory:' || version === 0 || version >= MIGRATIONS.length) return;
  const copy = `${file}.v${version}.bak`;
  if (existsSync(copy)) return;
  try {
    db.prepare('VACUUM INTO ?').run(copy);
    restrict(copy);
  } catch (error) {
    // L'autre processus vient de créer la copie.
    if (!existsSync(copy)) throw error;
  }
}

/** Le temps de s'apercevoir d'un problème après un changement de format. */
const FORMAT_COPY_DAYS = 30;

/** Les anciennes copies gardent des données que la personne croit avoir supprimées. */
function pruneFormatCopies(file: string): void {
  const prefix = `${basename(file)}.v`;
  const limit = Date.now() - FORMAT_COPY_DAYS * 24 * 60 * 60_000;
  try {
    for (const name of readdirSync(dirname(file))) {
      if (!name.startsWith(prefix) || !/^\d+\.bak$/.test(name.slice(prefix.length))) continue;
      const path = join(dirname(file), name);
      if (statSync(path).mtimeMs < limit) rmSync(path, { force: true });
      else restrict(path);
    }
  } catch {
    // au prochain démarrage
  }
}

/** Créé avant SQLite, qui donne aux fichiers -wal et -shm les droits de la base. */
function prepareFile(file: string): void {
  mkdirSync(dirname(file), { recursive: true, mode: PRIVATE_FOLDER });
  try {
    closeSync(openSync(file, 'a', PRIVATE_FILE));
  } catch {
    // SQLite signalera le problème
  }
  for (const suffix of ['', '-wal', '-shm']) restrict(file + suffix);
}

/** Version relue sous verrou : l'application et le serveur MCP peuvent démarrer ensemble. */
function migrate(db: Db): void {
  if (schemaVersion(db) >= MIGRATIONS.length) return;
  transaction(db, () => {
    const created = schemaVersion(db) === 0;
    for (let version = schemaVersion(db); version < MIGRATIONS.length; version += 1) {
      const migration = MIGRATIONS[version];
      if (typeof migration === 'string') db.exec(migration);
      else migration(db);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    }
    if (created) db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(CREATED_WITH_KEY, JSON.stringify(VERSION));
  });
}

export function openDatabase(file: string): Db {
  if (file !== ':memory:') prepareFile(file);
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  // En WAL, NORMAL reste sûr et évite une écriture disque par commit.
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  backupBeforeMigration(db, file);
  migrate(db);
  if (file !== ':memory:') pruneFormatCopies(file);
  return db;
}

const openTransactions = new WeakSet<Db>();

/** Les appels imbriqués réutilisent la transaction englobante. */
export function transaction<T>(db: Db, fn: () => T): T {
  if (openTransactions.has(db)) return fn();
  // IMMEDIATE : verrou d'écriture d'emblée, en attendant l'autre processus.
  db.exec('BEGIN IMMEDIATE');
  openTransactions.add(db);
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    openTransactions.delete(db);
  }
}

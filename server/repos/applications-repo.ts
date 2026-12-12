import type { Application } from '../../shared/schema';
import { duplicateKey, offerUrlKey } from '../../shared/text';
import type { Db } from '../db';

/**
 * Champs d'une candidature, dans l'ordre des colonnes de la table : chaque colonne porte le nom du champ
 * en snake_case (contactName → contact_name). Les étiquettes sont stockées en JSON.
 */
type Field = keyof Application;
/** Refuse à la compilation une liste qui oublierait un champ de Application. */
const everyField = <const F extends readonly Field[]>(fields: F & ([Exclude<Field, F[number]>] extends [never] ? unknown : { missing: Exclude<Field, F[number]> })): F =>
  fields;

const FIELDS = everyField([
  'id', 'company', 'position', 'status', 'location', 'workMode', 'url', 'source', 'contactName', 'contactEmail', 'salary',
  'duration', 'startDate', 'appliedAt', 'deadline', 'nextActionAt', 'nextAction', 'interest', 'tags', 'notes', 'createdAt', 'updatedAt',
]);

type Row = Record<string, string | number | null>;
const COLUMN = Object.fromEntries(FIELDS.map((field) => [field, field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)])) as Record<
  (typeof FIELDS)[number],
  string
>;
const COLUMNS = FIELDS.map((field) => COLUMN[field]);

/** Candidature avec sa recherche, pour la sauvegarde. */
export type StoredApplication = Application & { searchId: string };

function parseTags(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

function fromRow(row: Row): Application {
  const app = Object.fromEntries(FIELDS.map((field) => [field, row[COLUMN[field]]])) as unknown as Application;
  return { ...app, tags: parseTags(String(row.tags)) };
}

function toParams(app: Application): Row {
  return Object.fromEntries(FIELDS.map((field) => [COLUMN[field], field === 'tags' ? JSON.stringify(app.tags) : app[field]])) as Row;
}

const INSERT_SQL = `INSERT INTO applications (${COLUMNS.join(', ')}, search_id)
  VALUES (${COLUMNS.map((c) => `:${c}`).join(', ')}, :search_id)`;

const UPDATE_SQL = `UPDATE applications SET ${COLUMNS.filter((c) => c !== 'id' && c !== 'created_at')
  .map((c) => `${c} = :${c}`)
  .join(', ')} WHERE id = :id`;

/** Les listes ne voient que la recherche ouverte ; un identifiant, lui, désigne une candidature de n'importe laquelle. */
export interface ApplicationsRepo {
  findAll(): Application[];
  /** Toutes les candidatures de toutes les recherches. */
  findEverything(): StoredApplication[];
  /** Nombre de candidatures, toutes recherches confondues. */
  count(): number;
  findById(id: string): Application | null;
  /** Dans la recherche ouverte, sauf si une autre est indiquée. */
  insert(app: Application, searchId?: string): void;
  update(app: Application): void;
  delete(id: string): boolean;
  deleteMany(ids: readonly string[]): number;
  deleteAll(): void;
  idsByStatus(status: string): string[];
  /** Clés des candidatures de la recherche ouverte (entreprise et poste, annonce), sans lire les fiches entières. */
  duplicateKeys(): { keys: Set<string>; urls: Set<string> };
}

export function createApplicationsRepo(db: Db, activeSearch: () => string): ApplicationsRepo {
  const insertStmt = db.prepare(INSERT_SQL);
  const updateStmt = db.prepare(UPDATE_SQL);
  const findAllStmt = db.prepare('SELECT * FROM applications WHERE search_id = ? ORDER BY updated_at DESC');
  const everythingStmt = db.prepare('SELECT * FROM applications ORDER BY updated_at DESC');
  const countStmt = db.prepare('SELECT count(*) AS n FROM applications');
  const findByIdStmt = db.prepare('SELECT * FROM applications WHERE id = ?');
  const deleteStmt = db.prepare('DELETE FROM applications WHERE id = ?');
  const idsByStatusStmt = db.prepare('SELECT id FROM applications WHERE status = ?');
  const keysStmt = db.prepare('SELECT company, position, url FROM applications WHERE search_id = ?');

  return {
    findAll: () => (findAllStmt.all(activeSearch()) as unknown as Row[]).map(fromRow),
    findEverything: () =>
      (everythingStmt.all() as unknown as Row[]).map((row) => ({ ...fromRow(row), searchId: String(row.search_id) })),
    count: () => Number((countStmt.get() as { n: number }).n),
    findById(id) {
      const row = findByIdStmt.get(id) as unknown as Row | undefined;
      return row ? fromRow(row) : null;
    },
    insert(app, searchId) {
      insertStmt.run({ ...toParams(app), search_id: searchId ?? activeSearch() });
    },
    update(app) {
      const { created_at: _ignored, ...params } = toParams(app);
      updateStmt.run(params);
    },
    delete: (id) => Number(deleteStmt.run(id).changes) > 0,
    deleteMany(ids) {
      return ids.reduce((count, id) => count + Number(deleteStmt.run(id).changes), 0);
    },
    deleteAll() {
      db.exec('DELETE FROM applications');
    },
    idsByStatus: (status) => (idsByStatusStmt.all(status) as unknown as { id: string }[]).map((r) => r.id),
    duplicateKeys() {
      const rows = keysStmt.all(activeSearch()) as unknown as { company: string; position: string; url: string }[];
      return {
        keys: new Set(rows.map((r) => duplicateKey(r.company, r.position))),
        urls: new Set(rows.map((r) => offerUrlKey(r.url)).filter(Boolean)),
      };
    },
  };
}

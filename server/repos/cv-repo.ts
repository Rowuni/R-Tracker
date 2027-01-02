import type { BackupCv, CvLayout, StoredCv } from '../../shared/cv/model';
import type { Db } from '../db';

interface CvRow {
  id: string;
  file_name: string;
  pages: number | null;
  in_columns: number;
  text: string;
  imported_at: string;
  layout: string | null;
  dismissed: string;
}

const COLUMNS = 'id, file_name, pages, in_columns, text, imported_at, layout, dismissed';

const fromRow = (row: CvRow): StoredCv => ({
  id: row.id, fileName: row.file_name, pages: row.pages, columns: row.in_columns === 1, text: row.text, importedAt: row.imported_at,
  layout: row.layout === null ? null : (JSON.parse(row.layout) as CvLayout), dismissed: JSON.parse(row.dismissed) as string[],
});

export interface CvRepo {
  /** Dans l'ordre d'ajout. Communs à toutes les recherches. */
  list(): StoredCv[];
  count(): number;
  /** null : aucun CV de cet identifiant. */
  preview(id: string): string[] | null;
  insert(cv: BackupCv): void;
  find(id: string): StoredCv | null;
  update(cv: BackupCv): boolean;
  dismiss(id: string, issues: readonly string[]): boolean;
  delete(id: string): boolean;
  exportAll(): BackupCv[];
  replaceAll(cvs: readonly BackupCv[]): void;
}

export function createCvRepo(db: Db): CvRepo {
  const listStmt = db.prepare(`SELECT ${COLUMNS} FROM cvs ORDER BY rowid`);
  const allStmt = db.prepare(`SELECT ${COLUMNS}, preview FROM cvs ORDER BY rowid`);
  const countStmt = db.prepare('SELECT COUNT(*) AS n FROM cvs');
  const previewStmt = db.prepare('SELECT preview FROM cvs WHERE id = ?');
  const insertStmt = db.prepare('INSERT INTO cvs (file_name, pages, in_columns, text, preview, imported_at, layout, dismissed, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const updateStmt = db.prepare('UPDATE cvs SET file_name = ?, pages = ?, in_columns = ?, text = ?, preview = ?, imported_at = ?, layout = ?, dismissed = ? WHERE id = ?');
  const findStmt = db.prepare(`SELECT ${COLUMNS} FROM cvs WHERE id = ?`);
  const dismissStmt = db.prepare('UPDATE cvs SET dismissed = ? WHERE id = ?');
  const deleteStmt = db.prepare('DELETE FROM cvs WHERE id = ?');

  const values = (cv: BackupCv) =>
    [cv.fileName, cv.pages, cv.columns ? 1 : 0, cv.text, JSON.stringify(cv.preview), cv.importedAt,
      cv.layout === null ? null : JSON.stringify(cv.layout), JSON.stringify(cv.dismissed), cv.id] as const;
  const insert = (cv: BackupCv) => void insertStmt.run(...values(cv));

  return {
    list: () => (listStmt.all() as unknown as CvRow[]).map(fromRow),
    count: () => (countStmt.get() as { n: number }).n,
    preview(id) {
      const row = previewStmt.get(id) as { preview: string } | undefined;
      return row ? (JSON.parse(row.preview) as string[]) : null;
    },
    find(id) {
      const row = findStmt.get(id) as unknown as CvRow | undefined;
      return row ? fromRow(row) : null;
    },
    insert,
    dismiss: (id, issues) => Number(dismissStmt.run(JSON.stringify(issues), id).changes) > 0,
    update: (cv) => Number(updateStmt.run(...values(cv)).changes) > 0,
    delete: (id) => Number(deleteStmt.run(id).changes) > 0,
    exportAll: () =>
      (allStmt.all() as unknown as (CvRow & { preview: string })[]).map((row) => ({ ...fromRow(row), preview: JSON.parse(row.preview) as string[] })),
    replaceAll(cvs) {
      db.exec('DELETE FROM cvs');
      cvs.forEach(insert);
    },
  };
}

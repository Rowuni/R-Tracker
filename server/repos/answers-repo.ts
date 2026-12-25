import type { Answer } from '../../shared/schema';
import type { Db } from '../db';

export function createAnswersRepo(db: Db) {
  const listStmt = db.prepare('SELECT id, label, text FROM answers ORDER BY position');
  const insertStmt = db.prepare('INSERT INTO answers (id, label, text, position) VALUES (?, ?, ?, (SELECT coalesce(max(position), -1) + 1 FROM answers))');
  const updateStmt = db.prepare('UPDATE answers SET label = ?, text = ? WHERE id = ?');
  const deleteStmt = db.prepare('DELETE FROM answers WHERE id = ?');

  return {
    list: (): Answer[] => (listStmt.all() as unknown as Answer[]).map(({ id, label, text }) => ({ id, label, text })),
    insert: (answer: Answer): void => void insertStmt.run(answer.id, answer.label, answer.text),
    update: (answer: Answer): boolean => Number(updateStmt.run(answer.label, answer.text, answer.id).changes) > 0,
    delete: (id: string): boolean => Number(deleteStmt.run(id).changes) > 0,
    deleteAll: (): void => db.exec('DELETE FROM answers'),
  };
}

export type AnswersRepo = ReturnType<typeof createAnswersRepo>;

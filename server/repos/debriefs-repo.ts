import type { Debrief, DebriefKind, DebriefWithApplication } from '../../shared/schema';
import type { Db } from '../db';

interface DebriefRow {
  id: string;
  application_id: string;
  kind: string;
  date: string;
  questions: string;
  salary: string;
  feeling: number | null;
  notes: string;
  answer_by: string | null;
  created_at: string;
  company?: string;
  position?: string;
}

function fromRow(row: DebriefRow): Debrief {
  return {
    id: row.id,
    applicationId: row.application_id,
    kind: row.kind as DebriefKind,
    date: row.date,
    questions: row.questions,
    salary: row.salary,
    feeling: row.feeling,
    notes: row.notes,
    answerBy: row.answer_by,
    createdAt: row.created_at,
  };
}

function toParams(debrief: Debrief) {
  return {
    id: debrief.id,
    application_id: debrief.applicationId,
    kind: debrief.kind,
    date: debrief.date,
    questions: debrief.questions,
    salary: debrief.salary,
    feeling: debrief.feeling,
    notes: debrief.notes,
    answer_by: debrief.answerBy,
    created_at: debrief.createdAt,
  };
}

const ORDER = 'ORDER BY d.date DESC, d.created_at DESC';

/** Supprimés avec leur candidature (ON DELETE CASCADE). */
export function createDebriefsRepo(db: Db, activeSearch: () => string) {
  const listStmt = db.prepare(`SELECT d.*, a.company, a.position FROM debriefs d
    JOIN applications a ON a.id = d.application_id WHERE a.search_id = ? ${ORDER}`);
  const allStmt = db.prepare(`SELECT d.* FROM debriefs d ${ORDER}`);
  const findStmt = db.prepare('SELECT * FROM debriefs WHERE id = ?');
  const insertStmt = db.prepare(`INSERT INTO debriefs
    (id, application_id, kind, date, questions, salary, feeling, notes, answer_by, created_at)
    VALUES (:id, :application_id, :kind, :date, :questions, :salary, :feeling, :notes, :answer_by, :created_at)`);
  const updateStmt = db.prepare(`UPDATE debriefs SET application_id = :application_id, kind = :kind, date = :date, questions = :questions,
    salary = :salary, feeling = :feeling, notes = :notes, answer_by = :answer_by, created_at = :created_at WHERE id = :id`);
  const deleteStmt = db.prepare('DELETE FROM debriefs WHERE id = ?');

  return {
    list: (): DebriefWithApplication[] =>
      (listStmt.all(activeSearch()) as unknown as DebriefRow[]).map((row) => ({ ...fromRow(row), company: row.company ?? '', position: row.position ?? '' })),
    findEverything: (): Debrief[] => (allStmt.all() as unknown as DebriefRow[]).map(fromRow),
    findById(id: string): Debrief | null {
      const row = findStmt.get(id) as unknown as DebriefRow | undefined;
      return row ? fromRow(row) : null;
    },
    insert: (debrief: Debrief): void => void insertStmt.run(toParams(debrief)),
    update: (debrief: Debrief): void => void updateStmt.run(toParams(debrief)),
    delete: (id: string): boolean => Number(deleteStmt.run(id).changes) > 0,
  };
}

export type DebriefsRepo = ReturnType<typeof createDebriefsRepo>;

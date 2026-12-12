import type { ApplicationEvent, EventType, EventWithApplication } from '../../shared/schema';
import type { Db } from '../db';

interface EventRow {
  id: string;
  application_id: string;
  type: string;
  date: string;
  title: string;
  description: string;
  from_status: string | null;
  to_status: string | null;
  created_at: string;
  company?: string;
  position?: string;
}

function fromRow(row: EventRow): ApplicationEvent {
  return {
    id: row.id,
    applicationId: row.application_id,
    type: row.type as EventType,
    date: row.date,
    title: row.title,
    description: row.description,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    createdAt: row.created_at,
  };
}

export interface EventsRepo {
  /** Historique de la recherche ouverte. */
  findAll(): EventWithApplication[];
  /** Historique de toutes les recherches, pour la sauvegarde. */
  findEverything(): ApplicationEvent[];
  findByApplication(applicationId: string): ApplicationEvent[];
  /** Entretiens et appels d'un jour (AAAA-MM-JJ) de la recherche ouverte, dans l'ordre de la journée. */
  scheduledOn(day: string): EventWithApplication[];
  insert(event: ApplicationEvent): void;
  delete(id: string): boolean;
  deleteAll(): void;
}

const ORDER = 'ORDER BY e.date DESC, e.created_at DESC';

export function createEventsRepo(db: Db, activeSearch: () => string): EventsRepo {
  const insertStmt = db.prepare(`INSERT INTO events
    (id, application_id, type, date, title, description, from_status, to_status, created_at)
    VALUES (:id, :application_id, :type, :date, :title, :description, :from_status, :to_status, :created_at)`);
  const findAllStmt = db.prepare(`SELECT e.*, a.company, a.position FROM events e
    JOIN applications a ON a.id = e.application_id WHERE a.search_id = ? ${ORDER}`);
  const scheduledStmt = db.prepare(`SELECT e.*, a.company, a.position FROM events e
    JOIN applications a ON a.id = e.application_id
    WHERE a.search_id = ? AND e.type IN ('interview', 'call') AND e.date >= ? AND e.date <= ?
    ORDER BY e.date, e.created_at`);
  const everythingStmt = db.prepare(`SELECT e.* FROM events e ${ORDER}`);
  const findByAppStmt = db.prepare(`SELECT e.* FROM events e WHERE e.application_id = ? ${ORDER}`);
  const deleteStmt = db.prepare('DELETE FROM events WHERE id = ?');

  const withApplication = (row: EventRow): EventWithApplication => ({ ...fromRow(row), company: row.company ?? '', position: row.position ?? '' });

  return {
    findAll: () => (findAllStmt.all(activeSearch()) as unknown as EventRow[]).map(withApplication),
    // « AAAA-MM-JJ » et « AAAA-MM-JJTHH:MM » du jour sont tous entre le jour et le jour suivi de « T99 ».
    scheduledOn: (day) => (scheduledStmt.all(activeSearch(), day, `${day}T99`) as unknown as EventRow[]).map(withApplication),
    findEverything: () => (everythingStmt.all() as unknown as EventRow[]).map(fromRow),
    findByApplication: (applicationId) =>
      (findByAppStmt.all(applicationId) as unknown as EventRow[]).map(fromRow),
    insert(event) {
      insertStmt.run({
        id: event.id,
        application_id: event.applicationId,
        type: event.type,
        date: event.date,
        title: event.title,
        description: event.description,
        from_status: event.fromStatus,
        to_status: event.toStatus,
        created_at: event.createdAt,
      });
    },
    delete: (id) => Number(deleteStmt.run(id).changes) > 0,
    deleteAll() {
      db.exec('DELETE FROM events');
    },
  };
}

import type { Phase, PipelineColumn, Tone } from '../../shared/pipeline';
import type { Db } from '../db';

interface ColumnRow {
  id: string;
  label: string;
  description: string;
  tone: string;
  phase: string;
  position: number;
  archived: number;
}

function fromRow(row: ColumnRow): PipelineColumn {
  return { ...row, tone: row.tone as Tone, phase: row.phase as Phase, archived: row.archived === 1 };
}

export interface ColumnsRepo {
  /** Toutes les colonnes, archivées comprises. */
  findAll(): PipelineColumn[];
  save(column: PipelineColumn): void;
  replaceAll(columns: readonly PipelineColumn[]): void;
}

export function createColumnsRepo(db: Db): ColumnsRepo {
  const findAllStmt = db.prepare('SELECT * FROM pipeline_columns ORDER BY archived, position');
  const saveStmt = db.prepare(`INSERT INTO pipeline_columns (id, label, description, tone, phase, position, archived)
    VALUES (:id, :label, :description, :tone, :phase, :position, :archived)
    ON CONFLICT(id) DO UPDATE SET label = excluded.label, description = excluded.description, tone = excluded.tone,
      phase = excluded.phase, position = excluded.position, archived = excluded.archived`);

  const save = (c: PipelineColumn): void => {
    saveStmt.run({
      id: c.id, label: c.label, description: c.description, tone: c.tone, phase: c.phase,
      position: c.position, archived: c.archived ? 1 : 0,
    });
  };

  return {
    findAll: () => (findAllStmt.all() as unknown as ColumnRow[]).map(fromRow),
    save,
    replaceAll(columns) {
      db.exec('DELETE FROM pipeline_columns');
      for (const column of columns) save(column);
    },
  };
}

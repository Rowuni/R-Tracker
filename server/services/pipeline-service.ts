import { randomUUID } from 'node:crypto';
import {
  NO_ANSWER_ID, PHASES, SUGGESTED_COLUMNS, createPipeline, deletionProblem, type Pipeline, type PipelineColumn,
} from '../../shared/pipeline';
import { withoutUndefined, type ColumnPatch } from '../../shared/schema';
import { normalizeText } from '../../shared/text';
import { transaction, type Db } from '../db';
import { NotFoundError, RuleError } from '../errors';
import type { ApplicationsRepo } from '../repos/applications-repo';
import type { ColumnsRepo } from '../repos/columns-repo';
import type { ApplicationsService } from './applications-service';

export interface PipelineServiceDeps {
  db: Db;
  columns: ColumnsRepo;
  applications: ApplicationsRepo;
  service: ApplicationsService;
}

interface NewColumn extends Pick<PipelineColumn, 'label' | 'description' | 'tone' | 'phase'> {
  afterId?: string;
}

/** Position d'insertion : après la colonne demandée, sinon à la suite de sa phase (ou de la phase précédente). */
function insertionIndex(pipeline: Pipeline, column: NewColumn): number {
  if (column.afterId !== undefined) {
    if (!pipeline.isVisible(column.afterId)) throw new NotFoundError('Colonne introuvable');
    return pipeline.rank(column.afterId) + 1;
  }
  const rank = PHASES.indexOf(column.phase);
  const last = pipeline.columns.findLastIndex((c) => PHASES.indexOf(c.phase) <= rank);
  return last + 1;
}

export function createPipelineService({ db, columns, applications, service }: PipelineServiceDeps) {
  const load = () => createPipeline(columns.findAll());

  function requireVisible(pipeline: Pipeline, id: string): PipelineColumn {
    if (!pipeline.isVisible(id)) throw new NotFoundError('Colonne introuvable');
    return pipeline.get(id);
  }

  /** Deux colonnes du même nom seraient indiscernables dans les listes et à l'import. */
  function requireFreeLabel(pipeline: Pipeline, label: string, exceptId?: string): void {
    const key = normalizeText(label);
    if (pipeline.columns.some((c) => c.id !== exceptId && normalizeText(c.label) === key)) {
      throw new RuleError('Une colonne « {0} » existe déjà', label);
    }
  }

  function saveOrder(ordered: readonly PipelineColumn[]): void {
    ordered.forEach((column, position) => columns.save({ ...column, position }));
  }

  /** Colonne « Sans réponse » : celle de l'utilisateur s'il en a une, sinon la colonne proposée, créée ou rétablie. */
  function ensureNoAnswerColumn(pipeline: Pipeline): PipelineColumn {
    if (pipeline.noAnswer) return pipeline.noAnswer;
    const suggested = SUGGESTED_COLUMNS.find((c) => c.id === NO_ANSWER_ID) as PipelineColumn;
    const taken = pipeline.columns.some((c) => normalizeText(c.label) === normalizeText(suggested.label));
    const previous = pipeline.has(NO_ANSWER_ID) ? pipeline.get(NO_ANSWER_ID) : null;
    const column: PipelineColumn = {
      ...(previous ?? suggested),
      phase: 'ghosted',
      label: taken ? `${suggested.label} (2)` : (previous?.label ?? suggested.label),
      archived: false,
    };
    const index = insertionIndex(pipeline, column);
    saveOrder(pipeline.columns.toSpliced(index, 0, column));
    return column;
  }

  return {
    list: (): PipelineColumn[] => columns.findAll(),
    /** Pipeline à jour, relu à chaque appel : l'application et le serveur MCP peuvent le modifier. */
    current: load,

    /** Classe des candidatures restées sans réponse (chaque déplacement est tracé dans l'historique). */
    classifyUnanswered(ids: readonly string[]): { moved: number; column: PipelineColumn } {
      return transaction(db, () => {
        const column = ensureNoAnswerColumn(load());
        return { moved: service.bulkUpdate(ids, { status: column.id }), column };
      });
    },

    create(input: NewColumn): PipelineColumn {
      return transaction(db, () => {
        const pipeline = load();
        requireFreeLabel(pipeline, input.label);
        const { afterId: _afterId, ...fields } = input;
        const index = insertionIndex(pipeline, input);
        const column: PipelineColumn = { ...fields, id: `c-${randomUUID()}`, position: index, archived: false };
        saveOrder(pipeline.columns.toSpliced(index, 0, column));
        return column;
      });
    },

    update(id: string, patch: ColumnPatch): PipelineColumn {
      return transaction(db, () => {
        const pipeline = load();
        const current = requireVisible(pipeline, id);
        if (patch.label !== undefined) requireFreeLabel(pipeline, patch.label, id);
        if (patch.phase !== undefined && patch.phase !== current.phase) {
          const problem = deletionProblem(pipeline, id);
          if (problem) throw new RuleError(problem.key, ...problem.args);
        }
        const updated = { ...current, ...withoutUndefined(patch) };
        columns.save(updated);
        return updated;
      });
    },

    reorder(ids: readonly string[]): PipelineColumn[] {
      return transaction(db, () => {
        const pipeline = load();
        const same = ids.length === pipeline.columns.length && new Set(ids).size === ids.length && ids.every(pipeline.isVisible);
        if (!same) throw new RuleError('L’ordre doit contenir chaque colonne une seule fois');
        saveOrder(ids.map(pipeline.get));
        return columns.findAll();
      });
    },

    /** Archive la colonne après avoir déplacé ses candidatures (chaque déplacement est tracé dans l'historique). */
    remove(id: string, moveTo?: string): { moved: number } {
      return transaction(db, () => {
        const pipeline = load();
        const column = requireVisible(pipeline, id);
        const problem = deletionProblem(pipeline, id);
        if (problem) throw new RuleError(problem.key, ...problem.args);
        const ids = applications.idsByStatus(id);
        if (ids.length > 0) {
          if (moveTo === undefined || moveTo === id) throw new RuleError('Choisissez où déplacer les candidatures de cette colonne');
          requireVisible(pipeline, moveTo);
          service.bulkUpdate(ids, { status: moveTo });
        }
        columns.save({ ...column, archived: true });
        return { moved: ids.length };
      });
    },
  };
}

export type PipelineService = ReturnType<typeof createPipelineService>;

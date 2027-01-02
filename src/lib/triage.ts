import type { Pipeline, PipelineColumn } from '@shared/pipeline';
import type { Application } from '@shared/schema';

export interface Decision {
  id: string;
  company: string;
  to: string;
  /** Restaurées telles quelles : une colonne « envoyée » a pu remplir la date. */
  before: Pick<Application, 'status' | 'appliedAt'>;
}

export function decisionFor({ id, company, status, appliedAt }: Application, to: string): Decision {
  return { id, company, to, before: { status, appliedAt } };
}

export function canUndo(decision: Decision, apps: readonly Application[]): boolean {
  return apps.some((a) => a.id === decision.id && a.status === decision.to);
}

/** Où va une offre triée. `later` : une colonne d'attente, s'il y en a une. */
export function triageColumns(pipeline: Pipeline): { keep: PipelineColumn; later: PipelineColumn | undefined; drop: PipelineColumn } {
  const { inbox, ready, discard } = pipeline;
  return {
    keep: ready.id === inbox.id ? pipeline.first('sent') : ready,
    later: pipeline.inPhase('prospect').find((c) => c.id !== inbox.id && c.id !== ready.id),
    drop: discard,
  };
}

export type TriageOrder = 'interest' | 'recent';

const byDate = (a: Application, b: Application): number => b.createdAt.localeCompare(a.createdAt);
const byInterest = (a: Application, b: Application): number => b.interest - a.interest || byDate(a, b);

export function sortTriage(waiting: readonly Application[], order: TriageOrder, skipped: readonly string[]): Application[] {
  const rank = (a: Application): number => skipped.lastIndexOf(a.id);
  const byOrder = order === 'recent' ? byDate : byInterest;
  return waiting.toSorted((a, b) => rank(a) - rank(b) || byOrder(a, b));
}

/** Position de la touche, pas son caractère (AZERTY). */
export function ratingFromKey({ key, code }: Pick<KeyboardEvent, 'key' | 'code'>): number | null {
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1] ?? (/^[1-5]$/.test(key) ? key : null);
  return digit === null ? null : Number(digit);
}

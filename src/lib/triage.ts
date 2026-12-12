import type { Application } from '@shared/schema';

export interface Decision {
  id: string;
  company: string;
  /** Colonne choisie. */
  to: string;
  /** Valeurs d'avant, remises telles quelles : passer par une colonne « envoyée » aurait rempli la date de candidature. */
  before: Pick<Application, 'status' | 'appliedAt'>;
}

export function decisionFor({ id, company, status, appliedAt }: Application, to: string): Decision {
  return { id, company, to, before: { status, appliedAt } };
}

/** Une décision s'annule tant que la candidature n'a pas bougé depuis. */
export function canUndo(decision: Decision, apps: readonly Application[]): boolean {
  return apps.some((a) => a.id === decision.id && a.status === decision.to);
}

export type TriageOrder = 'interest' | 'recent';

const byDate = (a: Application, b: Application): number => b.createdAt.localeCompare(a.createdAt);
const byInterest = (a: Application, b: Application): number => b.interest - a.interest || byDate(a, b);

/** Ordre de passage : les offres passées reviennent à la fin, dans l'ordre où on les a passées. */
export function sortTriage(waiting: readonly Application[], order: TriageOrder, skipped: readonly string[]): Application[] {
  const rank = (a: Application): number => skipped.lastIndexOf(a.id);
  const byOrder = order === 'recent' ? byDate : byInterest;
  return waiting.toSorted((a, b) => rank(a) - rank(b) || byOrder(a, b));
}

/**
 * Note de 1 à 5 donnée au clavier : la position de la touche compte, pas son caractère. Sans pavé numérique,
 * un clavier AZERTY donne « & é " ' ( » sur la rangée des chiffres.
 */
export function ratingFromKey({ key, code }: Pick<KeyboardEvent, 'key' | 'code'>): number | null {
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1] ?? (/^[1-5]$/.test(key) ? key : null);
  return digit === null ? null : Number(digit);
}

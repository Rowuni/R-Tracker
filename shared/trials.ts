/** Bases d'essai de la console du jeu : des candidatures inventées, gardées en mémoire. */
export const TRIAL_KINDS = ['empty', 'demo', 'medium', 'large', 'huge', 'giant', 'colossal', 'silent', 'columns', 'closed', 'interviews', 'late', 'triage', 'crowded', 'names', 'sectors', 'complete'] as const;
export type TrialKind = (typeof TRIAL_KINDS)[number];

/** En-tête des requêtes adressées à la base d'essai, et non à la vraie. */
export const TRIAL_HEADER = 'x-r-tracker-trial';

export interface Trial {
  id: string;
  kind: TrialKind;
  applications: number;
}

/**
 * Pipeline personnalisable : les colonnes sont des données (table pipeline_columns).
 * Les règles métier (relances, statistiques, date d'envoi…) ne connaissent jamais une colonne
 * par son identifiant, seulement par sa phase.
 */

import type { Text } from './i18n';

export const PHASES = [
  'prospect',
  'sent',
  'responded',
  'interview',
  'offer',
  'accepted',
  'rejected',
  'ghosted',
  'withdrawn',
] as const;
export type Phase = (typeof PHASES)[number];

export type PhaseGroup = 'prospect' | 'active' | 'closed';

export interface PhaseMeta {
  label: string;
  /** Conséquence concrète pour l'utilisateur, affichée à la création d'une colonne. */
  hint: string;
  group: PhaseGroup;
}

export const PHASE_META: Readonly<Record<Phase, PhaseMeta>> = {
  prospect: { label: 'Pas encore postulé', hint: 'Ne compte pas dans les candidatures envoyées.', group: 'prospect' },
  sent: { label: 'Candidature envoyée', hint: 'Compte comme envoyée et déclenche les rappels de relance.', group: 'active' },
  responded: { label: 'Réponse reçue', hint: 'Compte comme une réponse : test, étude de cas, appel RH…', group: 'active' },
  interview: { label: 'Entretien', hint: 'Compte comme un entretien obtenu.', group: 'active' },
  offer: { label: 'Proposition reçue', hint: 'Compte comme une offre obtenue.', group: 'active' },
  accepted: { label: 'Acceptée', hint: 'Recherche aboutie : plus aucun rappel.', group: 'closed' },
  rejected: {
    label: 'Refus',
    hint: 'Refus de l’entreprise (compte comme une réponse), ou offre écartée avant d’avoir postulé. Plus aucun rappel.',
    group: 'closed',
  },
  ghosted: {
    label: 'Sans réponse',
    hint: 'Envoyée, mais l’entreprise n’a jamais répondu : compte comme envoyée, pas comme une réponse. Plus aucun rappel.',
    group: 'closed',
  },
  withdrawn: { label: 'Abandonnée', hint: 'Écartée par vous : ne compte pas comme une réponse.', group: 'closed' },
};

export const GROUP_LABELS: Readonly<Record<PhaseGroup, string>> = {
  prospect: 'Prospection',
  active: 'En cours',
  closed: 'Clôturées',
};

/** Phases dont une colonne au moins doit rester visible (cible d'une action de l'application). */
const REQUIRED_PHASES: readonly Phase[] = ['prospect', 'sent', 'interview', 'accepted', 'rejected'];

/** La candidature est partie. */
export const SENT_PHASES: readonly Phase[] = ['sent', 'responded', 'interview', 'offer', 'accepted', 'rejected', 'ghosted'];
/** L'entreprise a répondu. */
export const RESPONSE_PHASES: readonly Phase[] = ['responded', 'interview', 'offer', 'accepted', 'rejected'];
/** Au moins un entretien a eu lieu. */
export const INTERVIEW_PHASES: readonly Phase[] = ['interview', 'offer', 'accepted'];
export const OFFER_PHASES: readonly Phase[] = ['offer', 'accepted'];

export const TONES = [
  'amber', 'orange', 'rose', 'fuchsia', 'violet', 'indigo', 'blue', 'sky', 'teal', 'emerald', 'lime', 'zinc',
] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABELS: Readonly<Record<Tone, string>> = {
  amber: 'Ambre', orange: 'Orange', rose: 'Rose', fuchsia: 'Fuchsia', violet: 'Violet', indigo: 'Indigo',
  blue: 'Bleu', sky: 'Ciel', teal: 'Sarcelle', emerald: 'Émeraude', lime: 'Citron vert', zinc: 'Gris',
};

export interface PipelineColumn {
  id: string;
  label: string;
  description: string;
  tone: Tone;
  phase: Phase;
  position: number;
  /** Colonne supprimée : masquée partout, mais conservée pour que l'historique et les statistiques restent justes. */
  archived: boolean;
}

function builtin(position: number, id: string, label: string, tone: Tone, phase: Phase, description: string): PipelineColumn {
  return { id, label, description, tone, phase, position, archived: false };
}

/** Colonnes créées à la première ouverture. Toutes sont ensuite modifiables et déplaçables. */
export const DEFAULT_COLUMNS: readonly PipelineColumn[] = [
  builtin(0, 'to_sort', 'À trier', 'amber', 'prospect', 'Offre récupérée, pas encore triée'),
  builtin(1, 'idea', 'Idée', 'fuchsia', 'prospect', 'Entreprise ou offre repérée, à creuser'),
  builtin(2, 'to_apply', 'À postuler', 'sky', 'prospect', 'Candidature à préparer et envoyer'),
  builtin(3, 'applied', 'Postulée', 'blue', 'sent', 'Candidature envoyée, en attente de réponse'),
  builtin(4, 'interview', 'Entretien', 'violet', 'interview', 'Processus d’entretiens en cours'),
  builtin(5, 'accepted', 'Acceptée', 'emerald', 'accepted', 'Proposition acceptée'),
  builtin(6, 'rejected', 'Refusée', 'rose', 'rejected', 'Refus de l’entreprise'),
  builtin(7, 'withdrawn', 'Abandonnée', 'zinc', 'withdrawn', 'Offre écartée (plus intéressante) ou candidature sans suite'),
];

/** Colonne créée au premier classement d'une candidature restée sans réponse. */
export const NO_ANSWER_ID = 'no_answer';

/**
 * Colonnes proposées en un clic dans la fenêtre « Nouvelle colonne » (et présentes dans les bases
 * créées avant la version 2.1). Leurs identifiants sont ceux des anciennes colonnes par défaut.
 */
export const SUGGESTED_COLUMNS: readonly PipelineColumn[] = [
  builtin(4, 'screening', 'Premiers tests', 'indigo', 'responded', 'Tests de présélection proposés par l’entreprise'),
  builtin(6, 'offer', 'Offre reçue', 'teal', 'offer', 'Proposition reçue, décision à prendre'),
  builtin(10, NO_ANSWER_ID, 'Sans réponse', 'orange', 'ghosted', 'Aucune nouvelle de l’entreprise malgré l’attente et les relances'),
];

/** Colonnes par défaut de la version 1 (sauvegardes v1, bases créées avant la version 2.1). */
export const LEGACY_COLUMNS: readonly PipelineColumn[] = (() => {
  const order = ['to_sort', 'idea', 'to_apply', 'applied', 'screening', 'interview', 'offer', 'accepted', 'rejected', 'withdrawn'];
  return [...DEFAULT_COLUMNS, ...SUGGESTED_COLUMNS]
    .filter((c) => order.includes(c.id))
    .map((c) => (c.id === 'rejected' ? { ...c, label: 'Rejetée', description: 'Réponse négative' } : c))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map((c, position) => ({ ...c, position }));
})();

export interface Pipeline {
  /** Colonnes visibles, dans l'ordre d'affichage. */
  columns: readonly PipelineColumn[];
  /** Colonne connue (même archivée). */
  has(id: string): boolean;
  isVisible(id: string): boolean;
  /** Toujours une colonne affichable : un identifiant inconnu donne une colonne grise de prospection. */
  get(id: string): PipelineColumn;
  phaseOf(id: string): Phase;
  groupOf(id: string): PhaseGroup;
  inPhase(phase: Phase): readonly PipelineColumn[];
  /** Première colonne visible d'une phase. */
  first(phase: Phase): PipelineColumn;
  /** Rang d'affichage, pour les tris (les colonnes masquées passent en dernier). */
  rank(id: string): number;
  /** Où arrivent les offres importées ou trouvées par une IA. */
  inbox: PipelineColumn;
  /** Où arrive une candidature créée sans statut : juste après la boîte de réception. */
  defaultColumn: PipelineColumn;
  /** Dernière étape avant l'envoi (« À postuler »). */
  ready: PipelineColumn;
  /** Où vont les offres écartées : « Abandonnée » si la colonne existe, sinon « Refusée ». */
  discard: PipelineColumn;
  /** Où classer une candidature restée sans réponse ; null tant qu'aucune colonne n'a cette signification. */
  noAnswer: PipelineColumn | null;
}

function unknownColumn(id: string): PipelineColumn {
  return { id, label: id, description: '', tone: 'zinc', phase: 'prospect', position: Number.MAX_SAFE_INTEGER, archived: true };
}

export function createPipeline(source: readonly PipelineColumn[]): Pipeline {
  const byId = new Map(source.map((c) => [c.id, c]));
  const columns = source.filter((c) => !c.archived).sort((a, b) => a.position - b.position);
  const ranks = new Map(columns.map((c, i) => [c.id, i]));

  const get = (id: string): PipelineColumn => byId.get(id) ?? unknownColumn(id);
  const inPhase = (phase: Phase) => columns.filter((c) => c.phase === phase);
  const first = (phase: Phase) =>
    inPhase(phase)[0] ?? LEGACY_COLUMNS.find((c) => c.phase === phase) ?? unknownColumn(phase);
  const prospects = inPhase('prospect');
  const inbox = first('prospect');

  return {
    columns,
    has: (id) => byId.has(id),
    isVisible: (id) => ranks.has(id),
    get,
    phaseOf: (id) => get(id).phase,
    groupOf: (id) => PHASE_META[get(id).phase].group,
    inPhase,
    first,
    rank: (id) => ranks.get(id) ?? columns.length,
    inbox,
    defaultColumn: prospects[1] ?? inbox,
    ready: prospects[prospects.length - 1] ?? inbox,
    discard: inPhase('withdrawn')[0] ?? first('rejected'),
    noAnswer: inPhase('ghosted')[0] ?? null,
  };
}

/** Première phase indispensable sans colonne visible, ou null si le pipeline est utilisable. */
export function missingPhase(pipeline: Pipeline): Phase | null {
  return REQUIRED_PHASES.find((phase) => pipeline.inPhase(phase).length === 0) ?? null;
}

/** Raison pour laquelle retirer une colonne de sa phase est impossible, ou null si c'est permis. */
export function deletionProblem(pipeline: Pipeline, id: string): Text | null {
  const { phase } = pipeline.get(id);
  if (!REQUIRED_PHASES.includes(phase) || pipeline.inPhase(phase).some((c) => c.id !== id)) return null;
  return { key: 'C’est la seule colonne « {0} ». Créez-en une autre avant de retirer celle-ci.', args: [PHASE_META[phase].label] };
}

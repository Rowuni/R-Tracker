import type { Phase, Pipeline } from '@shared/pipeline';
import type { Application, ApplicationEvent } from '@shared/schema';

/** Étapes d'une candidature qui avance. Refus, silence et abandon l'arrêtent en chemin. */
export const STAGES: readonly Phase[] = ['prospect', 'sent', 'responded', 'interview', 'offer', 'accepted'];

/** Jusqu'où elle est allée. Arrêtée, sa colonne ne le dit plus : son historique et la date d'envoi, si. */
export function reachedPhase(app: Pick<Application, 'appliedAt' | 'status'>, events: readonly Pick<ApplicationEvent, 'type' | 'toStatus'>[], pipeline: Pick<Pipeline, 'phaseOf'>): Phase {
  const phase = pipeline.phaseOf(app.status);
  if (STAGES.includes(phase)) return phase;
  const past = events.map((e): Phase => (e.type === 'interview' ? 'interview' : e.toStatus === null ? 'prospect' : pipeline.phaseOf(e.toStatus)));
  const least: Phase = app.appliedAt || phase !== 'withdrawn' ? 'sent' : 'prospect';
  return STAGES[Math.max(...[least, ...past].map((p) => STAGES.indexOf(p)))];
}

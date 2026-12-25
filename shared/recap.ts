import type { Phase, Pipeline } from './pipeline';
import type { Application, ApplicationEvent } from './schema';
import { applicationOutcomes, type Outcome } from './stats';

export const RECAP_STAGES = ['sent', 'responded', 'interviews', 'offers', 'accepted'] as const;
export type RecapStage = (typeof RECAP_STAGES)[number];

export const RECAP_EXITS = ['silent', 'refused', 'withdrawn', 'ongoing'] as const;
export type RecapExit = (typeof RECAP_EXITS)[number];

export interface RecapStep {
  stage: RecapStage;
  count: number;
  /** Ce que deviennent celles qui n'atteignent pas l'étape suivante. */
  exits: { exit: RecapExit; count: number }[];
}

function furthestStage(o: Outcome): RecapStage {
  if (o.accepted) return 'accepted';
  if (o.offered) return 'offers';
  if (o.interviewed) return 'interviews';
  return o.responded ? 'responded' : 'sent';
}

function exitOf(phase: Phase): RecapExit {
  if (phase === 'rejected') return 'refused';
  if (phase === 'withdrawn') return 'withdrawn';
  return phase === 'ghosted' ? 'silent' : 'ongoing';
}

/** Que des nombres : ni entreprise, ni poste, ni date. */
export function computeRecap(applications: readonly Application[], events: readonly ApplicationEvent[], pipeline: Pipeline): RecapStep[] {
  const stopped = applicationOutcomes(applications, events, pipeline).map((o) => ({
    rank: RECAP_STAGES.indexOf(furthestStage(o)),
    exit: exitOf(pipeline.phaseOf(o.application.status)),
  }));
  return RECAP_STAGES.map((stage, rank) => {
    const here = stopped.filter((s) => s.rank === rank);
    return {
      stage,
      count: stopped.filter((s) => s.rank >= rank).length,
      exits: stage === 'accepted' ? [] : RECAP_EXITS.map((exit) => ({ exit, count: here.filter((s) => s.exit === exit).length })).filter((e) => e.count > 0),
    };
  });
}

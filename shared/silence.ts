import { daysBetween } from './dates';
import type { Pipeline } from './pipeline';
import type { Application, ApplicationEvent } from './schema';
import { applicationOutcomes, responseDelays } from './stats';

/** En dessous, un délai ne dit rien : une seule réponse tardive le ferait doubler. */
export const MIN_RESPONSES = 10;
const SHARE = 0.9;

export interface UsualDelay {
  /** 9 réponses sur 10 sont arrivées en `days` jours au plus. */
  days: number;
  responses: number;
}

export function usualDelay(applications: readonly Application[], events: readonly ApplicationEvent[], pipeline: Pipeline): UsualDelay | null {
  const delays = responseDelays(applicationOutcomes(applications, events, pipeline)).sort((a, b) => a - b);
  if (delays.length < MIN_RESPONSES) return null;
  return { days: delays[Math.ceil(delays.length * SHARE) - 1]!, responses: delays.length };
}

const SIGNS_OF_LIFE: readonly ApplicationEvent['type'][] = ['follow_up', 'call', 'interview'];

/** Jours d'attente au-delà du délai habituel ; null si une réponse reste vraisemblable, si une suite est prévue ou si un échange est récent. */
export function longSilence(
  app: Application,
  events: readonly ApplicationEvent[],
  usual: UsualDelay | null,
  followUpDays: number,
  today: string,
  pipeline: Pipeline,
): number | null {
  if (usual === null || app.appliedAt === null || pipeline.phaseOf(app.status) !== 'sent') return null;
  if (app.nextActionAt !== null && app.nextActionAt >= today) return null;
  const waited = daysBetween(app.appliedAt, today);
  if (waited <= usual.days) return null;
  const recent = events.some((e) => e.applicationId === app.id && SIGNS_OF_LIFE.includes(e.type) && daysBetween(e.date.slice(0, 10), today) < followUpDays);
  return recent ? null : waited;
}

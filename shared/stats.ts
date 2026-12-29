import type { Application, ApplicationEvent } from './schema';
import { createOfferIndex } from './duplicates';
import { addDays, daysBetween, startOfWeek } from './dates';
import {
  INTERVIEW_PHASES,
  OFFER_PHASES,
  PHASES,
  RESPONSE_PHASES,
  SENT_PHASES,
  type Phase,
  type Pipeline,
} from './pipeline';

export interface WeeklyPoint {
  weekStart: string;
  count: number;
}

export interface DashboardStats {
  total: number;
  sent: number;
  active: number;
  responded: number;
  interviews: number;
  offers: number;
  responseRate: number | null;
  interviewRate: number | null;
  avgResponseDays: number | null;
  byPhase: Record<Phase, number>;
  byColumn: { id: string; count: number }[];
  weekly: WeeklyPoint[];
  thisWeek: number;
  triageWeekly: WeeklyPoint[];
  triagedThisWeek: number;
}

const WEEKS = 12;

/** « Refusée » sans date de candidature : écartée avant l'envoi. */
export function isSent(app: Application, pipeline: Pipeline): boolean {
  if (app.appliedAt !== null) return true;
  const phase = pipeline.phaseOf(app.status);
  return phase !== 'rejected' && SENT_PHASES.includes(phase);
}

/** Première sortie de « À trier » : un tri annulé ou un doublon ne gonfle pas l'objectif. */
export function triagedDates(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  pipeline: Pipeline,
): string[] {
  const inbox = pipeline.inbox.id;
  const firstExit = new Map<string, string>();
  for (const e of events) {
    if (e.type !== 'status_change' || e.fromStatus !== inbox || e.toStatus === inbox) continue;
    const current = firstExit.get(e.applicationId);
    if (current === undefined || e.date < current) firstExit.set(e.applicationId, e.date);
  }
  const exits = applications.flatMap((app) => {
    const date = firstExit.get(app.id);
    return date === undefined || app.status === inbox ? [] : [{ app, date }];
  });
  const offers = createOfferIndex();
  return exits
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter(({ app }) => offers.add(app))
    .map(({ date }) => date.slice(0, 10));
}

/** Étapes atteintes, y compris celle où la candidature a été créée : elle peut entrer dans le suivi déjà en entretien. */
function reachedIds(events: readonly ApplicationEvent[], phases: readonly Phase[], pipeline: Pipeline): Set<string> {
  return new Set(
    events
      .filter((e) => (e.type === 'status_change' || e.type === 'created') && e.toStatus !== null && phases.includes(pipeline.phaseOf(e.toStatus)))
      .map((e) => e.applicationId),
  );
}

/** Pour chaque candidature, sa première arrivée dans l'une de ces phases. */
export function firstReachedDates(events: readonly ApplicationEvent[], phases: readonly Phase[], pipeline: Pipeline): Map<string, string> {
  const result = new Map<string, string>();
  for (const e of events) {
    if (e.type !== 'status_change' || e.toStatus === null) continue;
    if (!phases.includes(pipeline.phaseOf(e.toStatus))) continue;
    const current = result.get(e.applicationId);
    if (current === undefined || e.date < current) result.set(e.applicationId, e.date);
  }
  return result;
}

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

function weeklyCounts(dates: Iterable<string>, today: string): WeeklyPoint[] {
  const currentWeek = startOfWeek(today);
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(currentWeek, (i - WEEKS + 1) * 7));
  const counts = new Map<string, number>(weeks.map((w) => [w, 0]));
  for (const date of dates) {
    const week = startOfWeek(date.slice(0, 10));
    const count = counts.get(week);
    if (count !== undefined) counts.set(week, count + 1);
  }
  return weeks.map((weekStart) => ({ weekStart, count: counts.get(weekStart) ?? 0 }));
}

export function responseDelays(outcomes: readonly Outcome[]): number[] {
  return outcomes.flatMap((o) => (o.responseDays === null ? [] : [o.responseDays]));
}

export function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : part / whole;
}

/** Un retour en prospection annule les réponses et entretiens précédents. */
export function currentJourneyEvents(events: readonly ApplicationEvent[], pipeline: Pipeline): ApplicationEvent[] {
  const restartedAt = new Map<string, string>();
  for (const e of events) {
    if (e.type !== 'status_change' || e.toStatus === null || pipeline.phaseOf(e.toStatus) !== 'prospect') continue;
    const current = restartedAt.get(e.applicationId);
    if (current === undefined || e.date > current) restartedAt.set(e.applicationId, e.date);
  }
  return events.filter((e) => {
    const restart = restartedAt.get(e.applicationId);
    return restart === undefined || e.date > restart;
  });
}

export interface Outcome {
  application: Application;
  responded: boolean;
  interviewed: boolean;
  offered: boolean;
  accepted: boolean;
  responseDays: number | null;
}

export function applicationOutcomes(
  applications: readonly Application[],
  allEvents: readonly ApplicationEvent[],
  pipeline: Pipeline,
): Outcome[] {
  const events = currentJourneyEvents(allEvents, pipeline);
  const respondedIds = reachedIds(events, RESPONSE_PHASES, pipeline);
  const interviewIds = reachedIds(events, INTERVIEW_PHASES, pipeline);
  const offerIds = reachedIds(events, OFFER_PHASES, pipeline);
  const acceptedIds = reachedIds(events, ['accepted'], pipeline);
  for (const e of events) if (e.type === 'interview') interviewIds.add(e.applicationId);
  const firsts = firstReachedDates(events, RESPONSE_PHASES, pipeline);
  return applications
    .filter((app) => isSent(app, pipeline))
    .map((app) => {
      const phase = pipeline.phaseOf(app.status);
      const first = firsts.get(app.id);
      const delay = app.appliedAt !== null && first !== undefined ? daysBetween(app.appliedAt, first) : null;
      return {
        application: app,
        responded: RESPONSE_PHASES.includes(phase) || respondedIds.has(app.id),
        interviewed: INTERVIEW_PHASES.includes(phase) || interviewIds.has(app.id),
        offered: OFFER_PHASES.includes(phase) || offerIds.has(app.id),
        accepted: phase === 'accepted' || acceptedIds.has(app.id),
        responseDays: delay !== null && delay >= 0 ? delay : null,
      };
    });
}

export function computeStats(
  applications: readonly Application[],
  allEvents: readonly ApplicationEvent[],
  today: string,
  pipeline: Pipeline,
): DashboardStats {
  const phase = (app: Application) => pipeline.phaseOf(app.status);
  const byPhase = Object.fromEntries(PHASES.map((p) => [p, 0])) as Record<Phase, number>;
  const perColumn = new Map<string, number>();
  for (const app of applications) {
    byPhase[phase(app)] += 1;
    perColumn.set(app.status, (perColumn.get(app.status) ?? 0) + 1);
  }
  const byColumn = pipeline.columns.map(({ id }) => ({ id, count: perColumn.get(id) ?? 0 }));

  const outcomes = applicationOutcomes(applications, allEvents, pipeline);
  const responded = outcomes.filter((o) => o.responded).length;
  const interviews = outcomes.filter((o) => o.interviewed).length;
  const offers = outcomes.filter((o) => o.offered).length;
  const weekly = weeklyCounts(outcomes.flatMap((o) => o.application.appliedAt ?? []), today);
  const triageWeekly = weeklyCounts(triagedDates(applications, allEvents, pipeline), today);

  return {
    total: applications.length,
    sent: outcomes.length,
    active: applications.filter((a) => pipeline.groupOf(a.status) === 'active').length,
    responded,
    interviews,
    offers,
    responseRate: ratio(responded, outcomes.length),
    interviewRate: ratio(interviews, outcomes.length),
    avgResponseDays: average(responseDelays(outcomes)),
    byPhase,
    byColumn,
    weekly,
    thisWeek: weekly[weekly.length - 1]?.count ?? 0,
    triageWeekly,
    triagedThisWeek: triageWeekly[triageWeekly.length - 1]?.count ?? 0,
  };
}

import type { Application, ApplicationEvent } from './schema';
import { duplicateKey } from './text';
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
  /** Nombre de candidatures par colonne visible, dans l'ordre du pipeline. */
  byColumn: { id: string; count: number }[];
  weekly: WeeklyPoint[];
  thisWeek: number;
  /** Offres sorties de « À trier », par semaine (voir triagedDates). */
  triageWeekly: WeeklyPoint[];
  triagedThisWeek: number;
}

const WEEKS = 12;

/** Partie vers l'entreprise. Une offre « Refusée » sans date de candidature a été écartée avant l'envoi. */
export function isSent(app: Application, pipeline: Pipeline): boolean {
  if (app.appliedAt !== null) return true;
  const phase = pipeline.phaseOf(app.status);
  return phase !== 'rejected' && SENT_PHASES.includes(phase);
}

/**
 * Date (AAAA-MM-JJ) à laquelle chaque offre a été triée : sa première sortie de « À trier ».
 * Pour que l'objectif de tri ne se gonfle pas artificiellement :
 * - une offre revenue dans « À trier » (tri annulé) ne compte plus, et la retrier ne la compte qu'une fois ;
 * - deux fiches pour la même offre (même entreprise, même poste) ne comptent qu'une fois.
 */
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
  const byOffer = new Map<string, string>();
  for (const app of applications) {
    const date = firstExit.get(app.id);
    if (date === undefined || app.status === inbox) continue;
    const key = duplicateKey(app.company, app.position);
    const current = byOffer.get(key);
    if (current === undefined || date < current) byOffer.set(key, date);
  }
  return [...byOffer.values()].map((d) => d.slice(0, 10));
}

function reachedIds(events: readonly ApplicationEvent[], phases: readonly Phase[], pipeline: Pipeline): Set<string> {
  return new Set(
    events
      .filter((e) => e.type === 'status_change' && e.toStatus !== null && phases.includes(pipeline.phaseOf(e.toStatus)))
      .map((e) => e.applicationId),
  );
}

function firstResponseDates(events: readonly ApplicationEvent[], pipeline: Pipeline): Map<string, string> {
  const result = new Map<string, string>();
  for (const e of events) {
    if (e.type !== 'status_change' || e.toStatus === null) continue;
    if (!RESPONSE_PHASES.includes(pipeline.phaseOf(e.toStatus))) continue;
    const current = result.get(e.applicationId);
    if (current === undefined || e.date < current) result.set(e.applicationId, e.date);
  }
  return result;
}

/** Moyenne arrondie au dixième ; null sans valeur. */
export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Nombre de dates par semaine, sur les WEEKS dernières semaines (la dernière est la semaine en cours). */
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

/** Délais de réponse connus, en jours. */
export function responseDelays(outcomes: readonly Outcome[]): number[] {
  return outcomes.flatMap((o) => (o.responseDays === null ? [] : [o.responseDays]));
}

/** Part d'un total ; null si le total est nul. */
export function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : part / whole;
}

/**
 * Ne garde que les événements du parcours en cours : si une candidature est
 * revenue en prospection (« À trier », « Idée »…), ce qui précède était une correction
 * (ou un test) et ne doit pas compter comme réponse ou entretien obtenu.
 */
function currentJourneyEvents(events: readonly ApplicationEvent[], pipeline: Pipeline): ApplicationEvent[] {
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

/** Parcours d'une candidature envoyée : étapes atteintes et délai de première réponse. */
export interface Outcome {
  application: Application;
  responded: boolean;
  interviewed: boolean;
  offered: boolean;
  accepted: boolean;
  /** Jours entre l'envoi et la première réponse, si elle est connue. */
  responseDays: number | null;
}

/** Une ligne par candidature envoyée, avec les mêmes règles que les chiffres du tableau de bord. */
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
  const firsts = firstResponseDates(events, pipeline);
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

  // Mêmes règles que la page Statistiques : une seule définition de « a répondu », « entretien », « offre ».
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

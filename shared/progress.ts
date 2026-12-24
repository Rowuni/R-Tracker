import { timestampToLocalDate } from './dates';
import { INTERVIEW_PHASES, OFFER_PHASES, RESPONSE_PHASES, type Pipeline } from './pipeline';
import type { Application, ApplicationEvent } from './schema';
import { applicationOutcomes, currentJourneyEvents, firstReachedDates, triagedDates, type Outcome } from './stats';

/** XP de chaque étape franchie. Un refus est une réponse : il compte comme les autres. */
export const XP = {
  triaged: 1,
  followUp: 5,
  sent: 10,
  responded: 10,
  interviewed: 25,
  offered: 100,
  accepted: 200,
} as const;
export type XpSource = keyof typeof XP;

type Metric = XpSource | 'rejected' | 'declined';

export const ACHIEVEMENTS = [
  { id: 'sent-1', metric: 'sent', goal: 1 },
  { id: 'sent-10', metric: 'sent', goal: 10 },
  { id: 'sent-25', metric: 'sent', goal: 25 },
  { id: 'sent-50', metric: 'sent', goal: 50 },
  { id: 'sent-100', metric: 'sent', goal: 100 },
  { id: 'triaged-10', metric: 'triaged', goal: 10 },
  { id: 'triaged-50', metric: 'triaged', goal: 50 },
  { id: 'triaged-200', metric: 'triaged', goal: 200 },
  { id: 'responded-1', metric: 'responded', goal: 1 },
  { id: 'interviewed-1', metric: 'interviewed', goal: 1 },
  { id: 'interviewed-5', metric: 'interviewed', goal: 5 },
  { id: 'offered-1', metric: 'offered', goal: 1 },
  { id: 'accepted-1', metric: 'accepted', goal: 1 },
  { id: 'followUp-1', metric: 'followUp', goal: 1 },
  { id: 'rejected-1', metric: 'rejected', goal: 1 },
  { id: 'declined-1', metric: 'declined', goal: 1 },
] as const satisfies readonly { id: string; metric: Metric; goal: number }[];
export type AchievementId = (typeof ACHIEVEMENTS)[number]['id'];

export interface Achievement {
  id: AchievementId;
  goal: number;
  /** Plafonné à `goal`. */
  count: number;
  /** Jour où il a été obtenu ; null s'il ne l'est pas, ou si l'historique ne le dit pas. */
  date: string | null;
}

export interface Level {
  level: number;
  /** XP gagnés depuis le début du niveau. */
  levelXp: number;
  /** XP à gagner pour passer au suivant. */
  levelSize: number;
}

export interface Progress extends Level {
  xp: number;
  achievements: Achievement[];
}

const LEVEL_STEP = 50;

export function levelOf(xp: number): Level {
  let level = 1;
  let levelXp = xp;
  while (levelXp >= level * LEVEL_STEP) {
    levelXp -= level * LEVEL_STEP;
    level += 1;
  }
  return { level, levelXp, levelSize: level * LEVEL_STEP };
}

/** Un entretien prévu est obtenu le jour où il est noté, pas le jour où il a lieu. */
function interviewDates(events: readonly ApplicationEvent[], pipeline: Pipeline): Map<string, string> {
  const dates = firstReachedDates(events, INTERVIEW_PHASES, pipeline);
  for (const e of events) {
    if (e.type !== 'interview') continue;
    const noted = timestampToLocalDate(e.createdAt);
    const date = [e.date, noted, dates.get(e.applicationId) ?? e.date].sort()[0];
    dates.set(e.applicationId, date);
  }
  return dates;
}

type Dates = readonly (string | null)[];

/** Une entrée par étape franchie, de la plus ancienne à la plus récente ; sans date connue, en premier. */
function metricDates(
  applications: readonly Application[],
  allEvents: readonly ApplicationEvent[],
  today: string,
  pipeline: Pipeline,
): Record<Metric, Dates> {
  const events = currentJourneyEvents(allEvents, pipeline);
  const outcomes = applicationOutcomes(applications, allEvents, pipeline);
  const rejected = firstReachedDates(events, ['rejected'], pipeline);
  const phaseOf = (o: Outcome) => pipeline.phaseOf(o.application.status);
  const dated = (reached: (o: Outcome) => boolean, dates: ReadonlyMap<string, string>): Dates =>
    outcomes
      .filter(reached)
      .map((o) => dates.get(o.application.id)?.slice(0, 10) ?? null)
      .sort((a, b) => (a ?? '').localeCompare(b ?? ''));
  const sentDates = new Map(outcomes.flatMap(({ application: { id, appliedAt } }) => (appliedAt === null ? [] : [[id, appliedAt] as const])));

  return {
    sent: dated(() => true, sentDates),
    // Une même offre triée dans deux recherches compte une fois, comme tout doublon.
    triaged: triagedDates(applications, allEvents, pipeline),
    responded: dated((o) => o.responded, firstReachedDates(events, RESPONSE_PHASES, pipeline)),
    interviewed: dated((o) => o.interviewed, interviewDates(events, pipeline)),
    offered: dated((o) => o.offered, firstReachedDates(events, OFFER_PHASES, pipeline)),
    accepted: dated((o) => o.accepted, firstReachedDates(events, ['accepted'], pipeline)),
    followUp: allEvents.filter((e) => e.type === 'follow_up').map((e) => e.date.slice(0, 10)).filter((date) => date <= today).sort(),
    rejected: dated((o) => phaseOf(o) === 'rejected' || rejected.has(o.application.id), rejected),
    declined: dated((o) => o.offered && phaseOf(o) === 'withdrawn', firstReachedDates(events, ['withdrawn'], pipeline)),
  };
}

/** Tout se déduit du suivi : rien d'autre n'est enregistré. */
export function computeProgress(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  today: string,
  pipeline: Pipeline,
): Progress {
  const dates = metricDates(applications, events, today, pipeline);
  const xp = (Object.keys(XP) as XpSource[]).reduce((sum, source) => sum + XP[source] * dates[source].length, 0);
  return {
    xp,
    ...levelOf(xp),
    achievements: ACHIEVEMENTS.map(({ id, metric, goal }) => ({
      id, goal, count: Math.min(dates[metric].length, goal), date: dates[metric][goal - 1] ?? null,
    })),
  };
}

export const isUnlocked = ({ count, goal }: Achievement): boolean => count >= goal;

/** Un refus se fête s'il arrive, mais ne se propose pas comme but. */
const NOT_A_GOAL: readonly Metric[] = ['rejected', 'declined'];

/** Les plus proches d'être obtenus, un seul par sujet. */
export function nextAchievements({ achievements }: Progress, max = 3): Achievement[] {
  const metrics = new Map<AchievementId, Metric>(ACHIEVEMENTS.map(({ id, metric }) => [id, metric]));
  const seen = new Set<Metric | undefined>(NOT_A_GOAL);
  return achievements
    .filter((achievement) => {
      const metric = metrics.get(achievement.id);
      if (isUnlocked(achievement) || seen.has(metric)) return false;
      seen.add(metric);
      return true;
    })
    .sort((a, b) => b.count / b.goal - a.count / a.goal)
    .slice(0, max);
}

export function newlyUnlocked(before: Progress, after: Progress): AchievementId[] {
  const known = new Set(before.achievements.filter(isUnlocked).map(({ id }) => id));
  return after.achievements.filter((a) => isUnlocked(a) && !known.has(a.id)).map(({ id }) => id);
}

import type { Application, ApplicationEvent } from './schema';
import { applicationOutcomes, average, ratio, responseDelays, type Outcome } from './stats';
import type { Pipeline } from './pipeline';

/** Statistiques détaillées : ce qui marche, et en combien de temps les entreprises répondent. */

export type FunnelKey = 'sent' | 'responded' | 'interviews' | 'offers' | 'accepted';

export interface FunnelStep {
  key: FunnelKey;
  count: number;
  /** Part des candidatures envoyées. */
  fromSent: number | null;
  /** Part de l'étape précédente. */
  fromPrevious: number | null;
}

export interface DelayBucket {
  key: string;
  /** Borne basse incluse, en jours. */
  from: number;
  /** Borne haute exclue, en jours (null : sans limite). */
  to: number | null;
  count: number;
}

export interface ResponseTimes {
  count: number;
  median: number | null;
  mean: number | null;
  buckets: DelayBucket[];
}

export interface BreakdownRow {
  /** Source, étiquette ou mode de travail ; '' quand la fiche ne le précise pas. */
  key: string;
  sent: number;
  responded: number;
  interviews: number;
  responseRate: number | null;
  interviewRate: number | null;
}

export interface Insights {
  funnel: FunnelStep[];
  responseTimes: ResponseTimes;
  bySource: BreakdownRow[];
  byTag: BreakdownRow[];
  byWorkMode: BreakdownRow[];
}

const BUCKETS: readonly [string, number, number | null][] = [
  ['week', 0, 7], ['two-weeks', 7, 14], ['month', 14, 28], ['two-months', 28, 61], ['later', 61, null],
];
const MAX_ROWS = 12;
/** Libellé des candidatures dont la source n'est pas indiquée. */
export const UNKNOWN_SOURCE = 'Non renseignée';

function funnel(outcomes: readonly Outcome[]): FunnelStep[] {
  const counts: [FunnelKey, number][] = [
    ['sent', outcomes.length],
    ['responded', outcomes.filter((o) => o.responded).length],
    ['interviews', outcomes.filter((o) => o.interviewed).length],
    ['offers', outcomes.filter((o) => o.offered).length],
    ['accepted', outcomes.filter((o) => o.accepted).length],
  ];
  return counts.map(([key, count], i) => ({
    key,
    count,
    fromSent: ratio(count, outcomes.length),
    fromPrevious: i === 0 ? null : ratio(count, counts[i - 1]![1]),
  }));
}

function median(sorted: readonly number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function responseTimes(outcomes: readonly Outcome[]): ResponseTimes {
  const delays = responseDelays(outcomes).sort((a, b) => a - b);
  return {
    count: delays.length,
    median: median(delays),
    mean: average(delays),
    buckets: BUCKETS.map(([key, from, to]) => ({
      key, from, to, count: delays.filter((d) => d >= from && (to === null || d < to)).length,
    })),
  };
}

function breakdown(outcomes: readonly Outcome[], keysOf: (app: Application) => readonly string[]): BreakdownRow[] {
  const rows = new Map<string, Omit<BreakdownRow, 'responseRate' | 'interviewRate'>>();
  for (const o of outcomes) {
    for (const key of new Set(keysOf(o.application))) {
      const row = rows.get(key) ?? { key, sent: 0, responded: 0, interviews: 0 };
      rows.set(key, {
        key,
        sent: row.sent + 1,
        responded: row.responded + (o.responded ? 1 : 0),
        interviews: row.interviews + (o.interviewed ? 1 : 0),
      });
    }
  }
  return [...rows.values()]
    .sort((a, b) => b.sent - a.sent || a.key.localeCompare(b.key))
    .slice(0, MAX_ROWS)
    .map((row) => ({ ...row, responseRate: ratio(row.responded, row.sent), interviewRate: ratio(row.interviews, row.sent) }));
}

export function computeInsights(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  pipeline: Pipeline,
): Insights {
  const outcomes = applicationOutcomes(applications, events, pipeline);
  return {
    funnel: funnel(outcomes),
    responseTimes: responseTimes(outcomes),
    bySource: breakdown(outcomes, (app) => [app.source.trim()]),
    byTag: breakdown(outcomes, (app) => app.tags),
    byWorkMode: breakdown(outcomes, (app) => [app.workMode]),
  };
}

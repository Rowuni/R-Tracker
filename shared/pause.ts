import { addDays, daysBetween } from './dates';
import type { Pause } from './schema';

const covers = (pause: Pause, day: string): boolean => pause.from <= day && day < pause.resumeOn;

export function activePause(pauses: readonly Pause[], today: string): Pause | null {
  return pauses.find((p) => covers(p, today)) ?? null;
}

/** Jours de pause entre `from` inclus et `to` exclu ; deux pauses qui se chevauchent ne comptent qu'une fois. */
export function pausedDays(pauses: readonly Pause[], from: string, to: string): number {
  let counted = from;
  let total = 0;
  for (const pause of [...pauses].sort((a, b) => a.from.localeCompare(b.from))) {
    const start = pause.from > counted ? pause.from : counted;
    const end = pause.resumeOn < to ? pause.resumeOn : to;
    if (start >= end) continue;
    total += daysBetween(start, end);
    counted = end;
  }
  return total;
}

/** Retard sans les jours de pause : une action tombée pendant la pause est « à faire aujourd'hui » au retour. */
export function overdueSince(dueDate: string, today: string, pauses: readonly Pause[]): number {
  return daysBetween(dueDate, today) - pausedDays(pauses, dueDate, today);
}

export function pausedWeek(pauses: readonly Pause[], weekStart: string): boolean {
  return pausedDays(pauses, weekStart, addDays(weekStart, 7)) > 0;
}

export function startPause(pauses: readonly Pause[], today: string, resumeOn: string): Pause[] {
  return [...endPause(pauses, today), { from: today, resumeOn }];
}

/** Reprise anticipée ; une pause commencée le jour même n'a jamais eu lieu. */
export function endPause(pauses: readonly Pause[], today: string): Pause[] {
  return pauses.flatMap((p) => {
    if (!covers(p, today)) return [p];
    return p.from === today ? [] : [{ ...p, resumeOn: today }];
  });
}

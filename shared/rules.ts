import { translator, type Language } from './i18n';
import type { Application, ApplicationData, ApplicationEvent, Pause } from './schema';
import { addDays, daysBetween, timestampToLocalDate } from './dates';
import { activePause, overdueSince } from './pause';
import { SENT_PHASES, type Pipeline } from './pipeline';

/** Une offre « Refusée » avant l'envoi ne reçoit pas de date de candidature. */
export function applyStatusRules(
  previous: ApplicationData | null,
  next: ApplicationData,
  today: string,
  pipeline: Pipeline,
): ApplicationData {
  const statusChanged = previous === null || previous.status !== next.status;
  if (!statusChanged || next.appliedAt !== null) return next;
  const phase = pipeline.phaseOf(next.status);
  if (phase === 'rejected' && previous !== null && pipeline.phaseOf(previous.status) === 'prospect') return next;
  return SENT_PHASES.includes(phase) ? { ...next, appliedAt: today } : next;
}

export type ReminderKind = 'scheduled' | 'follow_up' | 'deadline';

export interface Reminder {
  application: Application;
  kind: ReminderKind;
  dueDate: string;
  /** > 0 : en retard de N jours, 0 : aujourd'hui, < 0 : dans N jours. */
  overdueDays: number;
  reason: string;
}

type Tr = ReturnType<typeof translator>;

const UPCOMING_WINDOW_DAYS = 7;
/** Au-delà, l'offre est sans doute close : plus de rappel. */
const DEADLINE_GRACE_DAYS = 7;

function scheduledReminder(app: Application, today: string, pauses: readonly Pause[], tr: Tr): Reminder | null {
  if (app.nextActionAt === null) return null;
  const overdueDays = overdueSince(app.nextActionAt, today, pauses);
  if (overdueDays < -UPCOMING_WINDOW_DAYS) return null;
  return {
    application: app,
    kind: 'scheduled',
    dueDate: app.nextActionAt,
    overdueDays,
    reason: app.nextAction || tr('Action prévue'),
  };
}

function deadlineReminder(app: Application, today: string, tr: Tr): Reminder | null {
  if (app.deadline === null) return null;
  const overdueDays = daysBetween(app.deadline, today);
  if (overdueDays < -UPCOMING_WINDOW_DAYS || overdueDays > DEADLINE_GRACE_DAYS) return null;
  let reason: string;
  if (overdueDays > 0) reason = tr('Date limite passée depuis {0} j. Postuler quand même ou écarter ?', overdueDays);
  else if (overdueDays === 0) reason = tr('Dernier jour pour postuler');
  else reason = tr('Date limite de candidature dans {0} j', -overdueDays);
  return { application: app, kind: 'deadline', dueDate: app.deadline, overdueDays, reason };
}

function mostUrgent(reminders: readonly (Reminder | null)[]): Reminder | null {
  return reminders.reduce<Reminder | null>(
    (best, r) => (r !== null && (best === null || r.dueDate < best.dueDate) ? r : best),
    null,
  );
}

function lastFollowUps(events: readonly ApplicationEvent[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const e of events) {
    if (e.type !== 'follow_up') continue;
    const day = e.date.slice(0, 10);
    const current = result.get(e.applicationId);
    if (current === undefined || day > current) result.set(e.applicationId, day);
  }
  return result;
}

function latest(dates: readonly (string | null | undefined)[]): string | null {
  return dates.reduce<string | null>((max, d) => (d && (max === null || d > max) ? d : max), null);
}

function silenceStart(app: Application, lastFollowUp: string | undefined): string {
  return latest([app.appliedAt, lastFollowUp]) ?? timestampToLocalDate(app.createdAt);
}

function followUpReminder(
  app: Application,
  today: string,
  followUpDays: number,
  lastFollowUp: string | undefined,
  pauses: readonly Pause[],
  tr: Tr,
): Reminder | null {
  const base = silenceStart(app, lastFollowUp);
  const dueDate = addDays(base, followUpDays);
  const overdueDays = overdueSince(dueDate, today, pauses);
  if (overdueDays < 0) return null;
  const silentDays = daysBetween(base, today);
  const sinceFollowUp = lastFollowUp !== undefined && base === lastFollowUp;
  return {
    application: app,
    kind: 'follow_up',
    dueDate,
    overdueDays,
    reason: sinceFollowUp
      ? tr('Relancée il y a {0} j, toujours sans réponse', silentDays)
      : tr('Pas de réponse depuis {0} j. Relancer ?', silentDays),
  };
}

export interface Unanswered {
  application: Application;
  silentDays: number;
}

/** Phase « envoyée » seulement ; `days` à 0 désactive. */
export function findUnanswered(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  today: string,
  days: number,
  pipeline: Pipeline,
): Unanswered[] {
  if (days <= 0) return [];
  const followUps = lastFollowUps(events);
  return applications
    .filter((app) => pipeline.phaseOf(app.status) === 'sent' && (app.nextActionAt === null || app.nextActionAt < today))
    .map((app) => ({ application: app, silentDays: daysBetween(silenceStart(app, followUps.get(app.id)), today) }))
    .filter((u) => u.silentDays >= days)
    .sort((a, b) => b.silentDays - a.silentDays);
}

/** Aucun rappel pendant une pause. Au retour, seules les dates limites, bien réelles, gardent leur retard. */
export function computeReminders(
  applications: readonly Application[],
  today: string,
  followUpDays: number,
  events: readonly ApplicationEvent[],
  pipeline: Pipeline,
  lang: Language = 'fr',
  pauses: readonly Pause[] = [],
): Reminder[] {
  if (activePause(pauses, today) !== null) return [];
  const tr = translator(lang);
  const followUps = lastFollowUps(events);
  return applications
    .filter((app) => pipeline.groupOf(app.status) !== 'closed')
    .map((app) => {
      const phase = pipeline.phaseOf(app.status);
      if (phase === 'prospect') return mostUrgent([scheduledReminder(app, today, pauses, tr), deadlineReminder(app, today, tr)]);
      return (
        scheduledReminder(app, today, pauses, tr) ??
        (app.nextActionAt === null && phase === 'sent'
          ? followUpReminder(app, today, followUpDays, followUps.get(app.id), pauses, tr)
          : null)
      );
    })
    .filter((r): r is Reminder => r !== null)
    .sort((a, b) => b.overdueDays - a.overdueDays);
}

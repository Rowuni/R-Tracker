import { LANGUAGES, translate, translator, type Language, type Text } from './i18n';
import type { Application, ApplicationData, ApplicationEvent } from './schema';
import { addDays, daysBetween, timestampToLocalDate } from './dates';
import { SENT_PHASES, type Pipeline } from './pipeline';

/** Action écrite par « Dans un mois » (carte « À envoyer »), dans la langue de l'interface. */
export const RESUME_IDEA: Text = { key: 'Reprendre cette idée ?', args: [] };

function isPostponedIdea(app: ApplicationData): boolean {
  return app.nextActionAt !== null && LANGUAGES.some((lang) => app.nextAction === translate(lang, RESUME_IDEA.key));
}

/**
 * Une offre « Refusée » avant l'envoi ne reçoit pas de date de candidature.
 * Une idée reportée qui change de colonne perd son rappel, qui bloquerait la relance.
 */
export function applyStatusRules(
  previous: ApplicationData | null,
  next: ApplicationData,
  today: string,
  pipeline: Pipeline,
): ApplicationData {
  const statusChanged = previous === null || previous.status !== next.status;
  if (!statusChanged) return next;
  const resumed = previous !== null && isPostponedIdea(next) && next.nextActionAt === previous.nextActionAt;
  const result = resumed ? { ...next, nextActionAt: null, nextAction: '' } : next;
  if (result.appliedAt !== null) return result;
  const phase = pipeline.phaseOf(result.status);
  if (phase === 'rejected' && previous !== null && pipeline.phaseOf(previous.status) === 'prospect') return result;
  return SENT_PHASES.includes(phase) ? { ...result, appliedAt: today } : result;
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

function scheduledReminder(app: Application, today: string, tr: Tr): Reminder | null {
  if (app.nextActionAt === null) return null;
  const overdueDays = daysBetween(app.nextActionAt, today);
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
  tr: Tr,
): Reminder | null {
  const base = silenceStart(app, lastFollowUp);
  const dueDate = addDays(base, followUpDays);
  const overdueDays = daysBetween(dueDate, today);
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
    .filter((app) => pipeline.phaseOf(app.status) === 'sent')
    .map((app) => ({ application: app, silentDays: daysBetween(silenceStart(app, followUps.get(app.id)), today) }))
    .filter((u) => u.silentDays >= days)
    .sort((a, b) => b.silentDays - a.silentDays);
}

export function computeReminders(
  applications: readonly Application[],
  today: string,
  followUpDays: number,
  events: readonly ApplicationEvent[],
  pipeline: Pipeline,
  lang: Language = 'fr',
): Reminder[] {
  const tr = translator(lang);
  const followUps = lastFollowUps(events);
  return applications
    .filter((app) => pipeline.groupOf(app.status) !== 'closed')
    .map((app) => {
      const phase = pipeline.phaseOf(app.status);
      if (phase === 'prospect') return mostUrgent([scheduledReminder(app, today, tr), deadlineReminder(app, today, tr)]);
      return (
        scheduledReminder(app, today, tr) ??
        (app.nextActionAt === null && phase === 'sent'
          ? followUpReminder(app, today, followUpDays, followUps.get(app.id), tr)
          : null)
      );
    })
    .filter((r): r is Reminder => r !== null)
    .sort((a, b) => b.overdueDays - a.overdueDays);
}

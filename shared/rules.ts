import { translator, type Language } from './i18n';
import type { Application, ApplicationData, ApplicationEvent } from './schema';
import { addDays, daysBetween, timestampToLocalDate } from './dates';
import { SENT_PHASES, type Pipeline } from './pipeline';

/**
 * Règles métier appliquées à chaque création / modification :
 * passer une candidature dans une phase « envoyée » renseigne la date de candidature si elle manque.
 * Exception : une offre de prospection classée en « Refusée » a été écartée avant l'envoi.
 */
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
/** Une date limite dépassée depuis plus longtemps n'est plus rappelée : l'offre est sans doute close. */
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

/** Date limite d'une offre pas encore envoyée : rappelée dans la semaine qui précède, et peu après. */
function deadlineReminder(app: Application, today: string, tr: Tr): Reminder | null {
  if (app.deadline === null) return null;
  const overdueDays = daysBetween(app.deadline, today);
  if (overdueDays < -UPCOMING_WINDOW_DAYS || overdueDays > DEADLINE_GRACE_DAYS) return null;
  let reason: string;
  if (overdueDays > 0) reason = tr('Date limite passée depuis {0} j — postuler quand même ou écarter ?', overdueDays);
  else if (overdueDays === 0) reason = tr('Dernier jour pour postuler');
  else reason = tr('Date limite de candidature dans {0} j', -overdueDays);
  return { application: app, kind: 'deadline', dueDate: app.deadline, overdueDays, reason };
}

/** Le rappel le plus pressant (date la plus proche) parmi ceux d'une candidature. */
function mostUrgent(reminders: readonly (Reminder | null)[]): Reminder | null {
  return reminders.reduce<Reminder | null>(
    (best, r) => (r !== null && (best === null || r.dueDate < best.dueDate) ? r : best),
    null,
  );
}

/** Date (AAAA-MM-JJ) de la dernière relance connue par candidature : événement « Relance » */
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

/** Début du silence : dernière relance, sinon date de candidature, sinon date d'ajout (ex. ligne importée sans date). */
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
      ? tr('Relancée il y a {0} j — toujours sans réponse', silentDays)
      : tr('Pas de réponse depuis {0} j — relancer ?', silentDays),
  };
}

export interface Unanswered {
  application: Application;
  /** Jours sans nouvelles depuis l'envoi ou la dernière relance. */
  silentDays: number;
}

/**
 * Candidatures envoyées (phase « envoyée » seulement : aucune réponse) restées sans nouvelles depuis au moins
 * `days` jours, à classer « Sans réponse ». Le silence court depuis l'envoi ou la dernière relance. 0 : désactivé.
 */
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

/** Liste des actions à mener : actions planifiées + relances suggérées. */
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

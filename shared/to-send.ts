import { daysBetween, timestampToLocalDate } from './dates';
import type { Pipeline } from './pipeline';
import type { Reminder } from './rules';
import type { Application, ApplicationEvent } from './schema';

const IDLE_IDEA_DAYS = 21;

export interface ToSend {
  /** Prêtes à être envoyées, la plus urgente d'abord. */
  offers: Application[];
  /** Une seule idée oubliée à la fois. */
  idea: Application | null;
}

/** Rappels de « À faire », qui n'en affiche qu'une partie. */
export interface TodoReminders {
  shown: readonly Reminder[];
  hidden: readonly Reminder[];
}

/** Date limite à venir, puis sans date, puis date passée : l'offre est sans doute close. */
function urgency(app: Application, today: string): number {
  if (app.deadline === null) return 1;
  return app.deadline >= today ? 0 : 2;
}

/** Ordre des candidatures à envoyer : la plus urgente d'abord. */
export function bySendOrder(today: string): (a: Application, b: Application) => number {
  return (a, b) =>
    urgency(a, today) - urgency(b, today)
    || (a.deadline ?? '').localeCompare(b.deadline ?? '')
    || b.interest - a.interest
    || a.createdAt.localeCompare(b.createdAt);
}

/** Dernier changement de chaque candidature. Un échange noté ne modifie pas `updatedAt`. */
function lastChanges(applications: readonly Application[], events: readonly ApplicationEvent[]): Map<string, string> {
  const result = new Map(applications.map((app) => [app.id, timestampToLocalDate(app.updatedAt)]));
  for (const event of events) {
    const current = result.get(event.applicationId);
    if (current === undefined) continue;
    const days = [current, event.date.slice(0, 10), timestampToLocalDate(event.createdAt)];
    result.set(event.applicationId, days.reduce((max, day) => (day > max ? day : max)));
  }
  return result;
}

/**
 * Ne répète pas ce que « À faire » affiche, ni ce qu'une action prévue y ramènera plus tard.
 * Un rappel qui n'y tient pas reste proposé ici.
 */
export function findToSend(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  today: string,
  todo: TodoReminders,
  pipeline: Pipeline,
): ToSend {
  const { inbox, ready } = pipeline;
  if (ready.id === inbox.id) return { offers: [], idea: null };
  const shown = new Set(todo.shown.map((r) => r.application.id));
  const hidden = new Set(todo.hidden.map((r) => r.application.id));
  const free = applications.filter((app) => !shown.has(app.id) && (app.nextActionAt === null || hidden.has(app.id)));

  const offers = free
    .filter((app) => app.status === ready.id)
    .sort(bySendOrder(today));

  const changes = lastChanges(applications, events);
  const lastChange = (app: Application) => changes.get(app.id) ?? today;
  const [idea = null] = free
    .filter((app) =>
      app.status !== inbox.id && app.status !== ready.id && pipeline.phaseOf(app.status) === 'prospect'
      && daysBetween(lastChange(app), today) >= IDLE_IDEA_DAYS)
    .sort((a, b) => lastChange(a).localeCompare(lastChange(b)) || a.updatedAt.localeCompare(b.updatedAt));

  return { offers, idea };
}

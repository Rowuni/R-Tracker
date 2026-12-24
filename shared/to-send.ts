import { daysBetween, timestampToLocalDate } from './dates';
import type { Pipeline } from './pipeline';
import type { Application } from './schema';

const IDLE_IDEA_DAYS = 21;

export interface ToSend {
  /** Prêtes à être envoyées, la plus urgente d'abord. */
  offers: Application[];
  /** Une seule idée oubliée à la fois. */
  idea: Application | null;
}

/** Date limite à venir, puis sans date, puis date passée : l'offre est sans doute close. */
function urgency(app: Application, today: string): number {
  if (app.deadline === null) return 1;
  return app.deadline >= today ? 0 : 2;
}

/** `reminded` : candidatures déjà affichées dans « À faire ». Une action prévue y ramènera les autres. */
export function findToSend(
  applications: readonly Application[],
  today: string,
  reminded: ReadonlySet<string>,
  pipeline: Pipeline,
): ToSend {
  const { inbox, ready } = pipeline;
  if (ready.id === inbox.id) return { offers: [], idea: null };
  const free = applications.filter((app) => app.nextActionAt === null && !reminded.has(app.id));

  const offers = free
    .filter((app) => app.status === ready.id)
    .sort((a, b) =>
      urgency(a, today) - urgency(b, today)
      || (a.deadline ?? '').localeCompare(b.deadline ?? '')
      || b.interest - a.interest
      || a.createdAt.localeCompare(b.createdAt));

  const [idea = null] = free
    .filter((app) =>
      app.status !== inbox.id && app.status !== ready.id && pipeline.phaseOf(app.status) === 'prospect'
      && daysBetween(timestampToLocalDate(app.updatedAt), today) >= IDLE_IDEA_DAYS)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));

  return { offers, idea };
}

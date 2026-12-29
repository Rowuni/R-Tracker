import type { Pipeline } from '@shared/pipeline';
import type { Reminder } from '@shared/rules';
import type { Application, Settings } from '@shared/schema';
import { startOfWeek } from '@shared/dates';
import type { ServiceId } from './models/buildings';
import { normalizeText } from '@shared/text';

/** Où aller pour accomplir un objectif. */
export type Target = { service: ServiceId } | { company: string } | { spot: 'port' | 'far' };

export const QUEST_IDS = ['first', 'follow-up', 'interview', 'apply', 'triage', 'week', 'ducklings'] as const;
export type QuestId = (typeof QUEST_IDS)[number];

export type Quest =
  | { id: 'first'; target: Target }
  | { id: 'follow-up'; count: number; company: string; target: Target }
  | { id: 'apply'; count: number; company: string; target: Target }
  | { id: 'triage'; count: number; target: Target }
  | { id: 'interview'; company: string; target: Target }
  | { id: 'week'; count: number; goal: number; target: Target }
  | { id: 'ducklings'; count: number; goal: number; target: null };

export interface QuestInput {
  applications: readonly Application[];
  reminders: readonly Reminder[];
  pipeline: Pipeline;
  settings: Pick<Settings, 'weeklyGoal'>;
  today: string;
  ducklings: number;
}

export const DUCKLINGS = 5;

/** Date limite à venir, puis sans date, puis date passée : l'offre est sans doute close. */
const urgency = ({ deadline }: Application, today: string): number => (deadline === null ? 1 : deadline >= today ? 0 : 2);

/** Candidatures prêtes, à envoyer : la plus urgente d'abord. */
export function readyToSend(applications: readonly Application[], pipeline: Pipeline, today: string): Application[] {
  if (pipeline.ready.id === pipeline.inbox.id) return [];
  return applications
    .filter((a) => a.status === pipeline.ready.id)
    .sort((a, b) => urgency(a, today) - urgency(b, today) || (a.deadline ?? '').localeCompare(b.deadline ?? '') || b.interest - a.interest || a.createdAt.localeCompare(b.createdAt));
}

/** Les objectifs viennent du suivi : ce qui presse d'abord, le jeu ensuite. */
export function computeQuests({ applications, reminders, pipeline, settings, today, ducklings }: QuestInput): Quest[] {
  const quests: Quest[] = [];
  if (applications.length === 0) quests.push({ id: 'first', target: { service: 'center' } });
  const due = reminders.filter((r) => r.overdueDays >= 0 && pipeline.phaseOf(r.application.status) !== 'prospect');
  if (due.length > 0) quests.push({ id: 'follow-up', count: due.length, company: due[0].application.company, target: { service: 'post' } });

  const meeting = applications.find((a) => pipeline.phaseOf(a.status) === 'interview');
  if (meeting) quests.push({ id: 'interview', company: meeting.company, target: { service: 'cafe' } });

  const ready = readyToSend(applications, pipeline, today);
  if (ready.length > 0) quests.push({ id: 'apply', count: ready.length, company: ready[0].company, target: { company: normalizeText(ready[0].company) || ready[0].company } });

  const waiting = applications.filter((a) => a.status === pipeline.inbox.id).length;
  if (waiting > 0) quests.push({ id: 'triage', count: waiting, target: { service: 'center' } });

  const monday = startOfWeek(today);
  const sent = applications.filter((a) => a.appliedAt !== null && a.appliedAt >= monday && a.appliedAt <= today).length;
  if (settings.weeklyGoal > 0 && sent < settings.weeklyGoal) quests.push({ id: 'week', count: sent, goal: settings.weeklyGoal, target: { service: 'center' } });
  if (ducklings < DUCKLINGS) quests.push({ id: 'ducklings', count: ducklings, goal: DUCKLINGS, target: null });
  return quests;
}

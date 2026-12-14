import { todayISO } from '@shared/dates';
import type { Pipeline } from '@shared/pipeline';
import { computeReminders, type Reminder } from '@shared/rules';
import type { Application, EventWithApplication } from '@shared/schema';
import { useApplications, useEvents, usePipeline, useSettings } from '@/lib/queries';
import { LANG } from '@/lib/i18n';

export interface Reminders {
  list: Reminder[];
  byId: ReadonlyMap<string, Reminder>;
  dueCount: number;
}

type Inputs = [readonly Application[], readonly EventWithApplication[], number, string, Pipeline];

const EMPTY_APPS: readonly Application[] = [];
const EMPTY_EVENTS: readonly EventWithApplication[] = [];

let last: { inputs: Inputs; result: Reminders } | null = null;

function remindersFor(...inputs: Inputs): Reminders {
  if (last && last.inputs.every((value, i) => value === inputs[i])) return last.result;
  const [apps, events, followUpDays, today, pipeline] = inputs;
  const list = computeReminders(apps, today, followUpDays, events, pipeline, LANG);
  const result = {
    list,
    byId: new Map(list.map((r) => [r.application.id, r])),
    dueCount: list.filter((r) => r.overdueDays >= 0).length,
  };
  last = { inputs, result };
  return result;
}

export function useReminders(): Reminders {
  const { data: apps = EMPTY_APPS } = useApplications();
  const { data: events = EMPTY_EVENTS } = useEvents();
  const { followUpDays } = useSettings();
  const pipeline = usePipeline();
  return remindersFor(apps, events, followUpDays, todayISO(), pipeline);
}

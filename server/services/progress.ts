import { toLocalISODate } from '../../shared/dates';
import { createPipeline } from '../../shared/pipeline';
import { computeProgress, type Progress } from '../../shared/progress';
import type { ApplicationsRepo } from '../repos/applications-repo';
import type { ColumnsRepo } from '../repos/columns-repo';
import type { EventsRepo } from '../repos/events-repo';

export interface ProgressDeps {
  applications: ApplicationsRepo;
  events: EventsRepo;
  columns: ColumnsRepo;
  now: () => Date;
}

/** Toutes recherches confondues : le niveau ne baisse pas quand on en change. */
export function createProgressService({ applications, events, columns, now }: ProgressDeps) {
  return {
    get: (): Progress =>
      computeProgress(applications.findEverything(), events.findEverything(), toLocalISODate(now()), createPipeline(columns.findAll())),
  };
}

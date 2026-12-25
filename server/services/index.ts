import type { Db } from '../db';
import { createApplicationsRepo } from '../repos/applications-repo';
import { createColumnsRepo } from '../repos/columns-repo';
import { createCvRepo } from '../repos/cv-repo';
import { createEventsRepo } from '../repos/events-repo';
import { createProfileRepo } from '../repos/profile-repo';
import { createSearchesRepo } from '../repos/searches-repo';
import { createSettingsRepo } from '../repos/settings-repo';
import { createApplicationsService } from './applications-service';
import { createBackupService } from './backup-service';
import { createNewsService } from './news';
import { createPipelineService } from './pipeline-service';
import { createSearchesService } from './searches-service';

export interface ServicesOptions {
  db: Db;
  now?: () => Date;
}

export function createServices({ db, now = () => new Date() }: ServicesOptions) {
  const settings = createSettingsRepo(db);
  const searchesRepo = createSearchesRepo(db, settings);
  const activeSearch = () => searchesRepo.activeId();
  const applicationsRepo = createApplicationsRepo(db, activeSearch);
  const events = createEventsRepo(db, activeSearch);
  const columns = createColumnsRepo(db);
  const cv = createCvRepo(settings);
  const profile = createProfileRepo(searchesRepo, activeSearch);
  const applications = createApplicationsService({ db, applications: applicationsRepo, events, columns, now });
  return {
    db,
    now,
    applications,
    events,
    settings,
    profile,
    cv,
    news: createNewsService(settings),
    searches: createSearchesService({ db, searches: searchesRepo, sampleData: () => settings.sampleData() && !settings.tourSample(), now }),
    pipeline: createPipelineService({ db, columns, applications: applicationsRepo, service: applications }),
    backup: createBackupService({ db, applications: applicationsRepo, events, settings, columns, cv, searches: searchesRepo, now }),
  };
}

export type Services = ReturnType<typeof createServices>;

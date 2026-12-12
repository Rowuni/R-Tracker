import type { Db } from '../db';
import { createApplicationsRepo } from '../repos/applications-repo';
import { createColumnsRepo } from '../repos/columns-repo';
import { createEventsRepo } from '../repos/events-repo';
import { createProfileRepo } from '../repos/profile-repo';
import { createSearchesRepo } from '../repos/searches-repo';
import { createSettingsRepo } from '../repos/settings-repo';
import { createApplicationsService } from './applications-service';
import { createBackupService } from './backup-service';
import { createPipelineService } from './pipeline-service';
import { createSearchesService } from './searches-service';

export interface ServicesOptions {
  db: Db;
  now?: () => Date;
  /**
   * Recherche fixée pour ce processus (serveur MCP d'une recherche lancée par l'application) : ses offres
   * restent dans cette recherche même si l'utilisateur en ouvre une autre pendant qu'elle tourne.
   */
  searchId?: string;
}

/** Assemble dépôts et services : même point d'entrée pour l'API HTTP et le serveur MCP. */
export function createServices({ db, now = () => new Date(), searchId }: ServicesOptions) {
  const settings = createSettingsRepo(db);
  const searchesRepo = createSearchesRepo(db, settings);
  const activeSearch = () => (searchId !== undefined && searchesRepo.findById(searchId) ? searchId : searchesRepo.activeId());
  const applicationsRepo = createApplicationsRepo(db, activeSearch);
  const events = createEventsRepo(db, activeSearch);
  const columns = createColumnsRepo(db);
  const profile = createProfileRepo(searchesRepo, activeSearch);
  const applications = createApplicationsService({ db, applications: applicationsRepo, events, columns, now });
  return {
    db,
    now,
    applications,
    events,
    settings,
    profile,
    searches: createSearchesService({ db, searches: searchesRepo, sampleData: () => settings.sampleData(), now }),
    pipeline: createPipelineService({ db, columns, applications: applicationsRepo, service: applications }),
    backup: createBackupService({ db, applications: applicationsRepo, events, settings, columns, searches: searchesRepo, now }),
  };
}

export type Services = ReturnType<typeof createServices>;

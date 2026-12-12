import { DEFAULT_PROFILE } from '../../shared/profile';
import { DEFAULT_COLUMNS, LEGACY_COLUMNS, PHASE_META, createPipeline, missingPhase, type PipelineColumn } from '../../shared/pipeline';
import { BACKUP_VERSION, DEFAULT_SETTINGS, type Backup, type RestoreResult } from '../../shared/schema';
import { DEFAULT_SEARCH_ID, DEFAULT_SEARCH_NAME, type StoredSearch } from '../../shared/searches';
import { transaction, type Db } from '../db';
import { RuleError } from '../errors';
import type { ApplicationsRepo } from '../repos/applications-repo';
import type { ColumnsRepo } from '../repos/columns-repo';
import type { EventsRepo } from '../repos/events-repo';
import type { SearchesRepo } from '../repos/searches-repo';
import type { SettingsRepo } from '../repos/settings-repo';

export interface BackupDeps {
  db: Db;
  applications: ApplicationsRepo;
  events: EventsRepo;
  settings: SettingsRepo;
  columns: ColumnsRepo;
  searches: SearchesRepo;
  now?: () => Date;
}

/** Colonnes de la sauvegarde (celles d'origine pour une version 1), après contrôle de cohérence. */
function columnsOf(backup: Backup): readonly PipelineColumn[] {
  const columns = backup.version === 1 ? LEGACY_COLUMNS : (backup.columns ?? []);
  const pipeline = createPipeline(columns);
  if (new Set(columns.map((c) => c.id)).size !== columns.length) throw new RuleError('Sauvegarde invalide : colonnes en double');
  const missing = missingPhase(pipeline);
  if (missing) throw new RuleError('Sauvegarde invalide : aucune colonne « {0} »', PHASE_META[missing].label);
  const lost = backup.applications.find((a) => !pipeline.isVisible(a.status));
  if (lost) throw new RuleError('Sauvegarde invalide : statut inconnu « {0} » ({1})', lost.status, lost.company);
  return columns;
}

/** Une seule recherche, comme avant les recherches multiples. */
function firstSearch(createdAt: string, profile: StoredSearch['profile']): StoredSearch {
  return { id: DEFAULT_SEARCH_ID, name: DEFAULT_SEARCH_NAME, createdAt, archivedAt: null, profile };
}

export function createBackupService(deps: BackupDeps) {
  const { db, applications, events, settings, columns, searches } = deps;
  const now = deps.now ?? (() => new Date());

  function clear(): void {
    events.deleteAll();
    applications.deleteAll();
  }

  /** Recherches de la sauvegarde ; une ancienne sauvegarde forme une seule recherche, avec son profil ou l'actuel. */
  function searchesOf(backup: Backup): { list: StoredSearch[]; active: string } {
    const list = backup.searches
      ? [...new Map(backup.searches.map((s) => [s.id, s])).values()]
      : [firstSearch(now().toISOString(), backup.profile ?? searches.profile(searches.activeId()))];
    const active = list.some((s) => s.id === backup.activeSearch) ? (backup.activeSearch as string) : list[0].id;
    return { list, active };
  }

  const service = {
    export(): Backup {
      return {
        version: BACKUP_VERSION,
        exportedAt: now().toISOString(),
        applications: applications.findEverything(),
        events: events.findEverything(),
        settings: settings.get(),
        columns: columns.findAll(),
        profile: searches.profile(searches.activeId()),
        searches: searches.exportAll(),
        activeSearch: searches.activeId(),
      };
    },

    /** Remplace toutes les données par celles de la sauvegarde. */
    restore(backup: Backup): RestoreResult {
      const restoredColumns = columnsOf(backup);
      return transaction(db, () => {
        const restoredSearches = searchesOf(backup);
        const searchIds = new Set(restoredSearches.list.map((s) => s.id));
        clear();
        settings.setSampleData(false);
        columns.replaceAll(restoredColumns);
        searches.replaceAll(restoredSearches.list);
        searches.setActive(restoredSearches.active);
        const ids = new Set<string>();
        for (const app of backup.applications) {
          if (ids.has(app.id)) continue;
          const searchId = app.searchId !== undefined && searchIds.has(app.searchId) ? app.searchId : restoredSearches.active;
          applications.insert(app, searchId);
          ids.add(app.id);
        }
        const validEvents = backup.events.filter((e) => ids.has(e.applicationId));
        const eventIds = new Set<string>();
        for (const event of validEvents) {
          if (eventIds.has(event.id)) continue;
          events.insert(event);
          eventIds.add(event.id);
        }
        if (backup.settings) settings.set({ ...settings.get(), ...backup.settings });
        return { applications: ids.size, events: eventIds.size };
      });
    },

    /** Efface candidatures et historique ; les colonnes, le profil et les réglages sont conservés. */
    reset(): void {
      transaction(db, () => {
        clear();
        settings.setSampleData(false);
      });
    },

    sampleActive(): boolean {
      return settings.sampleData();
    },

    /** Charge des données d'exemple pour découvrir l'application : refusé si de vraies candidatures existent. */
    loadSample(sample: Backup): RestoreResult {
      // Les données d'exemple remplacent tout : jamais sur des recherches déjà créées, même vides.
      if (applications.count() > 0 || searches.list().length > 1) {
        throw new RuleError('Les données d’exemple ne se chargent que dans une application vide.');
      }
      return transaction(db, () => {
        const result = service.restore(sample);
        settings.setSampleData(true);
        return result;
      });
    },

    /** Efface les données d'exemple et repart d'une application neuve (colonnes, profil et réglages par défaut). */
    clearSample(): void {
      if (!settings.sampleData()) throw new RuleError('Aucune donnée d’exemple à effacer.');
      transaction(db, () => {
        clear();
        columns.replaceAll(DEFAULT_COLUMNS);
        searches.replaceAll([firstSearch(now().toISOString(), DEFAULT_PROFILE)]);
        searches.setActive(DEFAULT_SEARCH_ID);
        settings.set({ ...DEFAULT_SETTINGS, language: settings.get().language });
        settings.setSampleData(false);
      });
    },
  };
  return service;
}

export type BackupService = ReturnType<typeof createBackupService>;

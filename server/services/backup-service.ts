import { DEFAULT_PROFILE } from '../../shared/profile';
import { DEFAULT_COLUMNS, LEGACY_COLUMNS, PHASE_META, createPipeline, missingPhase, type Phase, type Pipeline, type PipelineColumn } from '../../shared/pipeline';
import { BACKUP_VERSION, DEFAULT_SETTINGS, type Backup, type RestoreResult } from '../../shared/schema';
import { DEFAULT_SEARCH_ID, DEFAULT_SEARCH_NAME, type StoredSearch } from '../../shared/searches';
import { transaction, type Db } from '../db';
import { RuleError } from '../errors';
import type { AnswersRepo } from '../repos/answers-repo';
import type { ApplicationsRepo } from '../repos/applications-repo';
import type { ColumnsRepo } from '../repos/columns-repo';
import type { ContactsRepo } from '../repos/contacts-repo';
import type { DebriefsRepo } from '../repos/debriefs-repo';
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
  debriefs: DebriefsRepo;
  contacts: ContactsRepo;
  answers: AnswersRepo;
  now?: () => Date;
}

const DEMO_ID = 'demo-';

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

const uniqueById = <T extends { id: string }>(records: readonly T[]): T[] => [...new Map(records.map((r) => [r.id, r])).values()];

function firstSearch(createdAt: string, profile: StoredSearch['profile']): StoredSearch {
  return { id: DEFAULT_SEARCH_ID, name: DEFAULT_SEARCH_NAME, createdAt, archivedAt: null, profile };
}

/** Colonne la plus proche quand celle de l'exemple n'existe pas dans le pipeline. */
const NEAREST_PHASE: Readonly<Record<Phase, Phase>> = {
  prospect: 'prospect', sent: 'sent', responded: 'interview', interview: 'interview', offer: 'interview',
  accepted: 'accepted', rejected: 'rejected', ghosted: 'sent', withdrawn: 'rejected',
};

/** Les exemples dans les colonnes de l'utilisateur, sans les offres à trier : le tri de la visite porte sur la sienne. */
function fitted(sample: Backup, pipeline: Pipeline): Pick<Backup, 'applications' | 'events'> {
  const demo = createPipeline(columnsOf(sample));
  const place = (status: string): string => {
    if (pipeline.isVisible(status)) return status;
    const phase = demo.phaseOf(status);
    // La dernière colonne de prospection, jamais celle du tri.
    return (pipeline.inPhase(phase).at(-1) ?? pipeline.first(NEAREST_PHASE[phase])).id;
  };
  const applications = sample.applications
    .filter((a) => a.status !== demo.inbox.id)
    .map((a) => ({ ...a, status: place(a.status) }));
  const kept = new Set(applications.map((a) => a.id));
  const events = sample.events
    .filter((e) => kept.has(e.applicationId))
    .map((e) => ({ ...e, fromStatus: e.fromStatus && place(e.fromStatus), toStatus: e.toStatus && place(e.toStatus) }));
  return { applications, events };
}

export function createBackupService(deps: BackupDeps) {
  const { db, applications, events, settings, columns, searches, debriefs, contacts, answers } = deps;
  const now = deps.now ?? (() => new Date());

  /** Les notes d'entretien partent avec leur candidature. */
  function clear(): void {
    events.deleteAll();
    applications.deleteAll();
    contacts.deleteAll();
  }

  function searchesOf(backup: Backup): { list: StoredSearch[]; active: string } {
    const list = backup.searches
      ? uniqueById(backup.searches)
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
        debriefs: debriefs.findEverything(),
        contacts: contacts.list(),
        answers: answers.list(),
      };
    },

    restore(backup: Backup): RestoreResult {
      const restoredColumns = columnsOf(backup);
      return transaction(db, () => {
        const restoredSearches = searchesOf(backup);
        // Sauvegarde antérieure aux contacts : ceux d'ici sont gardés, comme le profil.
        const restoredContacts = uniqueById(backup.contacts ?? contacts.list());
        // De même pour les notes d'entretien des candidatures qu'elle contient.
        const restoredDebriefs = uniqueById(backup.debriefs ?? debriefs.findEverything());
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
        for (const debrief of restoredDebriefs) if (ids.has(debrief.applicationId)) debriefs.insert(debrief);
        for (const contact of restoredContacts) contacts.insert(contact);
        if (backup.answers) {
          answers.deleteAll();
          for (const answer of uniqueById(backup.answers)) answers.insert(answer);
        }
        if (backup.settings) settings.set({ ...settings.get(), ...backup.settings });
        return { applications: ids.size, events: eventIds.size };
      });
    },

    reset(): void {
      transaction(db, () => {
        clear();
        settings.setSampleData(false);
      });
    },

    sampleActive(): boolean {
      return settings.sampleData() && !settings.tourSample();
    },

    /** N'ajoute que des candidatures fictives, et seulement dans une application vide. */
    loadTourSample(sample: Backup): RestoreResult {
      if (applications.count() > 0) return { applications: 0, events: 0 };
      const demo = fitted(sample, createPipeline(columns.findAll()));
      return transaction(db, () => {
        for (const app of demo.applications) applications.insert(app);
        for (const event of demo.events) events.insert(event);
        settings.setTourSample();
        return { applications: demo.applications.length, events: demo.events.length };
      });
    },

    removeTourSample(): number {
      if (!settings.tourSample()) return 0;
      return transaction(db, () => {
        const ids = applications.findEverything().map((a) => a.id).filter((id) => id.startsWith(DEMO_ID));
        const removed = applications.deleteMany(ids);
        settings.setSampleData(false);
        return removed;
      });
    },

    loadSample(sample: Backup): RestoreResult {
      // Jamais sur des recherches déjà créées, même vides : tout serait remplacé.
      if (applications.count() > 0 || searches.list().length > 1 || contacts.list().length > 0 || answers.list().length > 0) {
        throw new RuleError('Les données d’exemple ne se chargent que dans une application vide.');
      }
      return transaction(db, () => {
        const result = service.restore(sample);
        settings.setSampleData(true);
        return result;
      });
    },

    clearSample(): void {
      if (!service.sampleActive()) throw new RuleError('Aucune donnée d’exemple à effacer.');
      transaction(db, () => {
        // Contacts et réponses écrits pendant l'essai : ce sont de vraies données, elles restent.
        const kept = contacts.list().filter((c) => !c.id.startsWith(DEMO_ID));
        clear();
        for (const contact of kept) contacts.insert(contact);
        for (const { id } of answers.list()) if (id.startsWith(DEMO_ID)) answers.delete(id);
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

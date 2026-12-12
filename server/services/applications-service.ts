import { randomUUID } from 'node:crypto';
import { toLocalISODate, toLocalISODateTime } from '../../shared/dates';
import { applyStatusRules } from '../../shared/rules';
import {
  EVENT_TYPE_LABELS,
  withApplicationDefaults,
  withoutUndefined,
  type AddEventResult,
  type Application,
  type ApplicationCreateInput,
  type ApplicationData,
  type ApplicationEvent,
  type ApplicationPatch,
  type ApplicationWithEvents,
  type BulkCreateResult,
  type EventInput,
  type EventType,
} from '../../shared/schema';
import { createPipeline, type Phase, type Pipeline } from '../../shared/pipeline';
import { duplicateKey, offerUrlKey } from '../../shared/text';
import { transaction, type Db } from '../db';
import { NotFoundError, RuleError } from '../errors';
import type { ApplicationsRepo } from '../repos/applications-repo';
import type { ColumnsRepo } from '../repos/columns-repo';
import type { EventsRepo } from '../repos/events-repo';

export interface ServiceDeps {
  db: Db;
  applications: ApplicationsRepo;
  events: EventsRepo;
  columns: ColumnsRepo;
  now?: () => Date;
}

/** Phase atteinte automatiquement lorsqu'on consigne un entretien. */
const AUTO_ADVANCE: Partial<Record<EventType, { to: Phase; from: readonly Phase[] }>> = {
  interview: { to: 'interview', from: ['prospect', 'sent', 'responded'] },
};

export interface AddOffersResult {
  created: Application[];
  duplicates: ApplicationCreateInput[];
}

export function createApplicationsService(deps: ServiceDeps) {
  const { db, applications, events, columns } = deps;
  const now = deps.now ?? (() => new Date());

  // Relu à chaque opération : les colonnes peuvent changer depuis l'application ou un autre processus.
  const loadPipeline = (): Pipeline => createPipeline(columns.findAll());

  function requireColumn(pipeline: Pipeline, status: string): void {
    if (!pipeline.isVisible(status)) throw new RuleError('Statut inconnu : « {0} »', status);
  }

  function requireApp(id: string): Application {
    const app = applications.findById(id);
    if (!app) throw new NotFoundError('Candidature introuvable');
    return app;
  }

  function recordEvent(
    applicationId: string,
    fields: Pick<ApplicationEvent, 'type' | 'title'> & Partial<ApplicationEvent>,
  ): ApplicationEvent {
    const event: ApplicationEvent = {
      id: randomUUID(),
      applicationId,
      date: toLocalISODateTime(now()),
      description: '',
      fromStatus: null,
      toStatus: null,
      createdAt: now().toISOString(),
      ...fields,
    };
    events.insert(event);
    return event;
  }

  function insertApplication(data: ApplicationData, eventTitle: string, pipeline: Pipeline): Application {
    requireColumn(pipeline, data.status);
    const timestamp = now().toISOString();
    const app: Application = { ...data, id: randomUUID(), createdAt: timestamp, updatedAt: timestamp };
    applications.insert(app);
    recordEvent(app.id, { type: 'created', title: eventTitle, toStatus: app.status });
    return app;
  }

  function applyPatch(current: Application, patch: ApplicationPatch, pipeline: Pipeline): Application {
    const merged: ApplicationData = { ...current, ...withoutUndefined(patch) };
    if (merged.status !== current.status) requireColumn(pipeline, merged.status);
    const next = applyStatusRules(current, merged, toLocalISODate(now()), pipeline);
    const updated: Application = { ...current, ...next, updatedAt: now().toISOString() };
    applications.update(updated);
    if (current.status !== updated.status) {
      recordEvent(current.id, {
        type: 'status_change',
        title: `${pipeline.get(current.status).label} → ${pipeline.get(updated.status).label}`,
        fromStatus: current.status,
        toStatus: updated.status,
      });
    }
    return updated;
  }

  return {
    list: (): Application[] => applications.findAll(),

    get(id: string): ApplicationWithEvents {
      return { ...requireApp(id), events: events.findByApplication(id) };
    },

    create(input: ApplicationCreateInput): Application {
      return transaction(db, () => {
        const pipeline = loadPipeline();
        const data = withApplicationDefaults(input, pipeline.defaultColumn.id);
        return insertApplication(applyStatusRules(null, data, toLocalISODate(now()), pipeline), 'Candidature ajoutée', pipeline);
      });
    },

    update(id: string, patch: ApplicationPatch): Application {
      return transaction(db, () => applyPatch(requireApp(id), patch, loadPipeline()));
    },

    /** Offre repérée passée dans la première colonne « envoyée » (depuis l'extension, après avoir postulé sur le site). */
    markApplied(id: string): Application {
      return transaction(db, () => {
        const pipeline = loadPipeline();
        const app = requireApp(id);
        if (pipeline.phaseOf(app.status) !== 'prospect') throw new RuleError('Cette candidature a déjà été envoyée.');
        return applyPatch(app, { status: pipeline.first('sent').id }, pipeline);
      });
    },

    remove(id: string): void {
      if (!applications.delete(id)) throw new NotFoundError('Candidature introuvable');
    },

    bulkCreate(inputs: readonly ApplicationCreateInput[], skipDuplicates: boolean): BulkCreateResult {
      return transaction(db, () => {
        const pipeline = loadPipeline();
        const { keys } = applications.duplicateKeys();
        let created = 0;
        let skipped = 0;
        for (const input of inputs) {
          const data = withApplicationDefaults(input, pipeline.defaultColumn.id);
          const key = duplicateKey(data.company, data.position);
          if (skipDuplicates && keys.has(key)) {
            skipped += 1;
            continue;
          }
          keys.add(key);
          insertApplication(data, 'Importée', pipeline);
          created += 1;
        }
        return { created, skipped };
      });
    },

    /**
     * Offres trouvées par une IA : toujours dans la boîte de réception, jamais en double
     * (même entreprise et même poste, ou même annonce).
     */
    addOffers(inputs: readonly Omit<ApplicationCreateInput, 'status'>[], origin: string): AddOffersResult {
      return transaction(db, () => {
        const pipeline = loadPipeline();
        const { keys, urls } = applications.duplicateKeys();
        const result: AddOffersResult = { created: [], duplicates: [] };
        for (const input of inputs) {
          const data = withApplicationDefaults({ ...input, status: pipeline.inbox.id }, pipeline.inbox.id);
          const key = duplicateKey(data.company, data.position);
          const url = offerUrlKey(data.url);
          if (keys.has(key) || (url !== '' && urls.has(url))) {
            result.duplicates.push(input);
            continue;
          }
          keys.add(key);
          if (url !== '') urls.add(url);
          result.created.push(insertApplication(data, origin, pipeline));
        }
        return result;
      });
    },

    bulkDelete: (ids: readonly string[]): number => transaction(db, () => applications.deleteMany(ids)),

    bulkUpdate(ids: readonly string[], patch: ApplicationPatch): number {
      return transaction(db, () => {
        const pipeline = loadPipeline();
        let updated = 0;
        for (const id of ids) {
          const current = applications.findById(id);
          if (!current) continue;
          applyPatch(current, patch, pipeline);
          updated += 1;
        }
        return updated;
      });
    },

    addEvent(applicationId: string, input: Required<EventInput>): AddEventResult {
      return transaction(db, () => {
        let application = requireApp(applicationId);
        const event = recordEvent(applicationId, {
          type: input.type,
          date: input.date,
          title: input.title || EVENT_TYPE_LABELS[input.type],
          description: input.description,
        });
        const rule = AUTO_ADVANCE[input.type];
        if (rule) {
          const pipeline = loadPipeline();
          if (rule.from.includes(pipeline.phaseOf(application.status))) application = applyPatch(application, { status: pipeline.first(rule.to).id }, pipeline);
        }
        return { event, application };
      });
    },

    removeEvent(id: string): void {
      if (!events.delete(id)) throw new NotFoundError('Événement introuvable');
    },
  };
}

export type ApplicationsService = ReturnType<typeof createApplicationsService>;

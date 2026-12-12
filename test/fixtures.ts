import { LEGACY_COLUMNS, createPipeline, type PipelineColumn } from '../shared/pipeline';
import { APPLICATION_DEFAULTS, type Application, type ApplicationEvent } from '../shared/schema';

/** Pipeline complet (une colonne par phase), utile pour tester toutes les règles. */
export const PIPELINE = createPipeline(LEGACY_COLUMNS);

export function makeColumn(overrides: Partial<PipelineColumn> = {}): PipelineColumn {
  return {
    id: 'c-perso', label: 'Étude de cas', description: '', tone: 'lime', phase: 'responded', position: 4.5, archived: false,
    ...overrides,
  };
}

let counter = 0;

export function makeApp(overrides: Partial<Application> = {}): Application {
  counter += 1;
  return {
    ...APPLICATION_DEFAULTS,
    status: 'idea',
    id: `app-${counter}`,
    company: `Entreprise ${counter}`,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makeEvent(overrides: Partial<ApplicationEvent> & { applicationId: string }): ApplicationEvent {
  counter += 1;
  return {
    id: `evt-${counter}`,
    type: 'note',
    date: '2026-01-01T10:00',
    title: 'Note',
    description: '',
    fromStatus: null,
    toStatus: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

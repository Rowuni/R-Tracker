import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COLUMNS, LEGACY_COLUMNS, PHASE_META, RESPONSE_PHASES, SENT_PHASES, SUGGESTED_COLUMNS, createPipeline, deletionProblem,
  type PipelineColumn,
} from './pipeline';

function custom(overrides: Partial<PipelineColumn>): PipelineColumn {
  return {
    id: 'c-cas', label: 'Étude de cas', description: '', tone: 'lime', phase: 'responded', position: 4.5, archived: false,
    ...overrides,
  };
}

describe('createPipeline', () => {
  it('trie les colonnes visibles par position et ignore les archivées', () => {
    const pipeline = createPipeline([custom({ position: 3.5 }), ...DEFAULT_COLUMNS, custom({ id: 'c-vieille', archived: true })]);
    const ids = pipeline.columns.map((c) => c.id);
    expect(ids.slice(3, 6)).toEqual(['applied', 'c-cas', 'interview']);
    expect(ids).not.toContain('c-vieille');
    expect(pipeline.isVisible('c-vieille')).toBe(false);
  });

  it('retrouve phase et groupe, y compris pour une colonne archivée', () => {
    const pipeline = createPipeline([...LEGACY_COLUMNS, custom({ archived: true })]);
    expect(pipeline.phaseOf('c-cas')).toBe('responded');
    expect(pipeline.groupOf('applied')).toBe('active');
    expect(pipeline.groupOf('withdrawn')).toBe('closed');
  });

  it('reste utilisable avec un identifiant inconnu', () => {
    const pipeline = createPipeline(DEFAULT_COLUMNS);
    expect(pipeline.get('fantome')).toMatchObject({ label: 'fantome', phase: 'prospect' });
    expect(pipeline.has('fantome')).toBe(false);
  });

  it('désigne la boîte de réception, la colonne par défaut et la dernière étape avant envoi', () => {
    const pipeline = createPipeline(DEFAULT_COLUMNS);
    expect(pipeline.inbox.id).toBe('to_sort');
    expect(pipeline.defaultColumn.id).toBe('idea');
    expect(pipeline.ready.id).toBe('to_apply');
    expect(pipeline.first('rejected').id).toBe('rejected');
  });

  it('propose huit colonnes par défaut, de « À trier » à « Abandonnée »', () => {
    expect(DEFAULT_COLUMNS.map((c) => c.label)).toEqual(['À trier', 'Idée', 'À postuler', 'Postulée', 'Entretien', 'Acceptée', 'Refusée', 'Abandonnée']);
    expect(new Set([...DEFAULT_COLUMNS, ...SUGGESTED_COLUMNS].map((c) => c.id)).size).toBe(11);
  });

  it('écarte les offres dans « Abandonnée » si elle existe, sinon dans « Refusée »', () => {
    expect(createPipeline(DEFAULT_COLUMNS).discard.id).toBe('withdrawn');
    expect(createPipeline(DEFAULT_COLUMNS.filter((c) => c.id !== 'withdrawn')).discard.id).toBe('rejected');
  });

  it('choisit la colonne par défaut d’après l’ordre, pas d’après son identifiant', () => {
    const without = (...ids: string[]) => createPipeline(DEFAULT_COLUMNS.map((c) => (ids.includes(c.id) ? { ...c, archived: true } : c)));
    expect(without('idea').defaultColumn.id).toBe('to_apply');
    expect(without('idea', 'to_apply').defaultColumn.id).toBe('to_sort');
  });
});

describe('deletionProblem', () => {
  it('autorise la suppression tant que la phase garde une colonne', () => {
    const pipeline = createPipeline(LEGACY_COLUMNS);
    expect(deletionProblem(pipeline, 'idea')).toBeNull();
    expect(deletionProblem(pipeline, 'screening')).toBeNull();
    expect(deletionProblem(pipeline, 'offer')).toBeNull();
    expect(deletionProblem(pipeline, 'withdrawn')).toBeNull();
  });

  it('refuse de supprimer la dernière colonne d’une phase indispensable', () => {
    const pipeline = createPipeline(DEFAULT_COLUMNS);
    expect(deletionProblem(pipeline, 'applied')?.args).toEqual(['Candidature envoyée']);
    expect(deletionProblem(createPipeline([...DEFAULT_COLUMNS, custom({ phase: 'sent' })]), 'applied')).toBeNull();
  });
});

describe('phase « Sans réponse »', () => {
  it('compte comme envoyée, pas comme une réponse, et clôt la candidature', () => {
    expect(SENT_PHASES).toContain('ghosted');
    expect(RESPONSE_PHASES).not.toContain('ghosted');
    expect(PHASE_META.ghosted.group).toBe('closed');
  });

  it('expose la colonne « Sans réponse » quand elle existe, sans changer les colonnes historiques', () => {
    const ghosted = SUGGESTED_COLUMNS.find((c) => c.phase === 'ghosted');
    expect(ghosted?.id).toBe('no_answer');
    expect(createPipeline(DEFAULT_COLUMNS).noAnswer).toBeNull();
    expect(createPipeline([...DEFAULT_COLUMNS, ghosted!]).noAnswer?.id).toBe('no_answer');
    expect(LEGACY_COLUMNS.map((c) => c.id)).not.toContain('no_answer');
  });
});

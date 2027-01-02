import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, SUGGESTED_COLUMNS, createPipeline } from '@shared/pipeline';
import { reachedPhase } from './stages';

const pipeline = createPipeline([...DEFAULT_COLUMNS, ...SUGGESTED_COLUMNS]);
const moved = (toStatus: string) => ({ type: 'status_change' as const, toStatus });
const reached = (status: string, appliedAt: string | null, events: Parameters<typeof reachedPhase>[1] = []) => reachedPhase({ status, appliedAt }, events, pipeline);

describe('chemin parcouru par une candidature', () => {
  it('suit la colonne tant que la candidature avance, même après un retour en arrière', () => {
    expect(reached('offer', null)).toBe('offer');
    expect(reached('applied', null, [moved('interview')])).toBe('sent');
  });
  it('retient l’étape la plus avancée après un refus ou un abandon', () => {
    expect(reached('rejected', '2026-09-01', [moved('rejected'), moved('interview'), moved('applied')])).toBe('interview');
    expect(reached('withdrawn', null, [moved('offer'), moved('withdrawn')])).toBe('offer');
  });
  it('compte un entretien noté sans changement de colonne', () => {
    expect(reached('rejected', '2026-09-01', [{ type: 'interview', toStatus: null }])).toBe('interview');
  });
  it('distingue une offre écartée avant ou après l’envoi', () => {
    expect(reached('withdrawn', null, [{ type: 'created', toStatus: 'to_sort' }])).toBe('prospect');
    expect(reached('withdrawn', '2026-09-01')).toBe('sent');
  });
  it('sait qu’un refus ou un silence suit forcément un envoi, même sans date', () => {
    expect(reached('rejected', null)).toBe('sent');
    expect(reached('no_answer', null)).toBe('sent');
  });
});

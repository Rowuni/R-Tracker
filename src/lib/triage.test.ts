import { describe, expect, it } from 'vitest';
import { makeApp } from '../../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from '@shared/pipeline';
import { canUndo, decisionFor, ratingFromKey, sortTriage, triageColumns } from './triage';

const offers = [
  makeApp({ id: 'a', interest: 3, createdAt: '2026-01-03T00:00:00.000Z' }),
  makeApp({ id: 'b', interest: 5, createdAt: '2026-01-01T00:00:00.000Z' }),
  makeApp({ id: 'c', interest: 5, createdAt: '2026-01-02T00:00:00.000Z' }),
];
const ids = (...args: Parameters<typeof sortTriage>) => sortTriage(...args).map((a) => a.id);

describe('sortTriage', () => {
  it('met les mieux notées en tête, puis les plus récentes', () => {
    expect(ids(offers, 'interest', [])).toEqual(['c', 'b', 'a']);
  });

  it('peut suivre la date d’ajout', () => {
    expect(ids(offers, 'recent', [])).toEqual(['a', 'c', 'b']);
  });

  it('renvoie les offres passées à la fin, la dernière passée en dernier', () => {
    expect(ids(offers, 'interest', ['c', 'b'])).toEqual(['a', 'c', 'b']);
    expect(ids(offers, 'interest', ['c', 'b', 'a', 'c'])).toEqual(['b', 'a', 'c']);
  });
});

describe('annulation', () => {
  const app = makeApp({ id: 'a', status: 'to_sort', appliedAt: null });
  const decision = decisionFor(app, 'applied');

  it('retient la colonne et la date de candidature d’avant', () => {
    expect(decision).toMatchObject({ to: 'applied', before: { status: 'to_sort', appliedAt: null } });
  });

  it('est refusée si la candidature a bougé depuis ou a été supprimée', () => {
    expect(canUndo(decision, [{ ...app, status: 'applied' }])).toBe(true);
    expect(canUndo(decision, [{ ...app, status: 'interview' }])).toBe(false);
    expect(canUndo(decision, [])).toBe(false);
  });
});

describe('ratingFromKey', () => {
  it('lit la rangée des chiffres en AZERTY comme en QWERTY, et le pavé numérique', () => {
    expect(ratingFromKey({ key: '&', code: 'Digit1' })).toBe(1);
    expect(ratingFromKey({ key: 'é', code: 'Digit2' })).toBe(2);
    expect(ratingFromKey({ key: '"', code: 'Digit3' })).toBe(3);
    expect(ratingFromKey({ key: '(', code: 'Digit5' })).toBe(5);
    expect(ratingFromKey({ key: '4', code: 'Numpad4' })).toBe(4);
    expect(ratingFromKey({ key: '2', code: '' })).toBe(2);
  });

  it('ignore les autres touches', () => {
    expect(ratingFromKey({ key: '-', code: 'Digit6' })).toBeNull();
    expect(ratingFromKey({ key: '0', code: 'Digit0' })).toBeNull();
    expect(ratingFromKey({ key: 'a', code: 'KeyQ' })).toBeNull();
  });
});

describe('triageColumns', () => {
  const pipeline = createPipeline(DEFAULT_COLUMNS);
  it('garde, met de côté ou écarte, dans les colonnes de chacun', () => {
    const { keep, later, drop } = triageColumns(pipeline);
    expect([keep.id, drop.id]).toEqual([pipeline.ready.id, pipeline.discard.id]);
    expect(later && pipeline.phaseOf(later.id)).toBe('prospect');
    expect([pipeline.inbox.id, pipeline.ready.id]).not.toContain(later?.id);
  });

  it('sans colonne pour préparer, une offre gardée est envoyée', () => {
    const single = createPipeline(DEFAULT_COLUMNS.filter((c) => c.phase !== 'prospect' || c.id === pipeline.inbox.id));
    const { keep, later } = triageColumns(single);
    expect(single.phaseOf(keep.id)).toBe('sent');
    expect(later).toBeUndefined();
  });
});

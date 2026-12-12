import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeColumn, makeEvent } from '../test/fixtures';
import { computeInsights } from './insights';
import { createPipeline } from './pipeline';

function scenario() {
  const linkedinA = makeApp({ status: 'interview', appliedAt: '2026-10-01', source: 'LinkedIn', tags: ['Data'], workMode: 'hybrid' });
  const linkedinB = makeApp({ status: 'applied', appliedAt: '2026-10-05', source: 'LinkedIn', tags: ['Data', 'Python'], workMode: 'remote' });
  const linkedinC = makeApp({ status: 'rejected', appliedAt: '2026-10-06', source: 'LinkedIn', tags: ['Python'] });
  const network = makeApp({ status: 'accepted', appliedAt: '2026-09-01', source: 'Réseau', workMode: 'hybrid' });
  const silent = makeApp({ status: 'no_answer', appliedAt: '2026-08-01', source: '' });
  const prospect = makeApp({ status: 'idea', source: 'LinkedIn' });
  const apps = [linkedinA, linkedinB, linkedinC, network, silent, prospect];
  const change = (app: typeof linkedinA, toStatus: string, date: string) =>
    makeEvent({ applicationId: app.id, type: 'status_change', toStatus, date: `${date}T10:00` });
  const events = [
    change(linkedinA, 'screening', '2026-10-04'),
    change(linkedinA, 'interview', '2026-10-10'),
    change(linkedinC, 'rejected', '2026-10-16'),
    change(network, 'interview', '2026-09-15'),
    change(network, 'offer', '2026-09-30'),
    change(network, 'accepted', '2026-10-02'),
  ];
  return { apps, events };
}

describe('computeInsights', () => {
  const pipeline = createPipeline([...PIPELINE.columns, makeColumn({ id: 'no_answer', label: 'Sans réponse', phase: 'ghosted', position: 20 })]);

  it('suit chaque étape de l’entonnoir, avec la conversion depuis l’étape précédente', () => {
    const { apps, events } = scenario();
    const { funnel } = computeInsights(apps, events, pipeline);
    expect(funnel.map((s) => [s.key, s.count])).toEqual([
      ['sent', 5], ['responded', 3], ['interviews', 2], ['offers', 1], ['accepted', 1],
    ]);
    expect(funnel[1]?.fromPrevious).toBeCloseTo(0.6);
    expect(funnel[2]?.fromPrevious).toBeCloseTo(2 / 3);
  });

  it('mesure les délais de première réponse (médiane, moyenne, répartition)', () => {
    const { apps, events } = scenario();
    const { responseTimes } = computeInsights(apps, events, pipeline);
    // Réponses en 3, 10 et 14 jours.
    expect(responseTimes).toMatchObject({ count: 3, median: 10, mean: 9 });
    expect(responseTimes.buckets.map((b) => b.count)).toEqual([1, 1, 1, 0, 0]);
  });

  it('compare les taux de réponse par source, étiquette et mode de travail', () => {
    const { apps, events } = scenario();
    const insights = computeInsights(apps, events, pipeline);
    expect(insights.bySource[0]).toMatchObject({ key: 'LinkedIn', sent: 3, responded: 2, interviews: 1 });
    expect(insights.bySource.find((r) => r.key === '')).toMatchObject({ sent: 1, responded: 0 });
    expect(insights.byTag.map((r) => [r.key, r.sent, r.responded])).toEqual([['Data', 2, 1], ['Python', 2, 1]]);
    expect(insights.byWorkMode.find((r) => r.key === 'hybrid')).toMatchObject({ sent: 2, responded: 2, interviews: 2 });
  });

  it('reste vide sans candidature envoyée', () => {
    const insights = computeInsights([makeApp({ status: 'idea' })], [], pipeline);
    expect(insights.responseTimes).toMatchObject({ count: 0, median: null, mean: null });
    expect(insights.funnel[0]?.count).toBe(0);
    expect(insights.bySource).toEqual([]);
  });
});

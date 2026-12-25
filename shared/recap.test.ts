import { describe, expect, it } from 'vitest';
import { makeApp, makeEvent, PIPELINE } from '../test/fixtures';
import { computeRecap } from './recap';
import { computeStats } from './stats';

describe('bilan', () => {
  const sent = (status: string) => makeApp({ status, appliedAt: '2026-01-01' });

  it('suit chaque candidature jusqu’à sa dernière étape, sans en perdre', () => {
    const afterInterview = sent('rejected');
    const events = [makeEvent({ applicationId: afterInterview.id, type: 'interview', date: '2026-01-20' })];
    const apps = [sent('applied'), sent('applied'), sent('rejected'), sent('accepted'), afterInterview, makeApp({ status: 'idea' })];
    const steps = computeRecap(apps, events, PIPELINE);

    expect(steps.map((s) => [s.stage, s.count])).toEqual([['sent', 5], ['responded', 3], ['interviews', 2], ['offers', 1], ['accepted', 1]]);
    expect(steps[0]!.exits).toEqual([{ exit: 'ongoing', count: 2 }]);
    expect(steps[1]!.exits).toEqual([{ exit: 'refused', count: 1 }]);
    expect(steps[2]!.exits).toEqual([{ exit: 'refused', count: 1 }]);
    steps.forEach((step, i) => {
      const next = steps[i + 1]?.count ?? step.count;
      expect(step.count - next).toBe(step.exits.reduce((sum, e) => sum + e.count, 0));
    });
  });

  it('donne les mêmes chiffres que les statistiques, même pour une embauche directe', () => {
    const apps = [sent('accepted'), sent('rejected'), sent('applied')];
    const { sent: envoyees, responded, interviews, offers } = computeStats(apps, [], '2026-02-01', PIPELINE);
    expect(computeRecap(apps, [], PIPELINE).slice(0, 4).map((s) => s.count)).toEqual([envoyees, responded, interviews, offers]);
  });

  it('est vide sans candidature envoyée', () => {
    expect(computeRecap([makeApp({ status: 'idea' })], [], PIPELINE).every((s) => s.count === 0)).toBe(true);
  });
});

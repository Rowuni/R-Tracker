import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeColumn, makeEvent } from '../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from './pipeline';
import { computeStats, isSent, triagedDates } from './stats';

const TODAY = '2026-11-12';

describe('computeStats', () => {
  it('compte les colonnes personnalisées selon leur phase, même après suppression', () => {
    const pipeline = createPipeline([...DEFAULT_COLUMNS, makeColumn({ id: 'c-cas', phase: 'responded', archived: true }), makeColumn({ id: 'c-oral', phase: 'interview' })]);
    const apps = [makeApp({ status: 'applied', appliedAt: '2026-10-01' }), makeApp({ status: 'c-oral', appliedAt: '2026-10-01' })];
    const events = [makeEvent({ applicationId: apps[0].id, type: 'status_change', toStatus: 'c-cas', date: '2026-10-05T10:00' })];
    const stats = computeStats(apps, events, TODAY, pipeline);
    expect(stats).toMatchObject({ sent: 2, responded: 2, interviews: 1 });
    expect(stats.byPhase.interview).toBe(1);
    expect(stats.byColumn.map((c) => c.id)).not.toContain('c-cas');
  });

  it('retourne des indicateurs vides sans données', () => {
    const stats = computeStats([], [], TODAY, PIPELINE);
    expect(stats.total).toBe(0);
    expect(stats.responseRate).toBeNull();
    expect(stats.avgResponseDays).toBeNull();
    expect(stats.weekly).toHaveLength(12);
    expect(stats.weekly.at(-1)?.weekStart).toBe('2026-11-09');
  });

  it('calcule le tunnel de conversion et les taux', () => {
    const apps = [
      makeApp({ status: 'idea' }),
      makeApp({ status: 'to_apply' }),
      makeApp({ status: 'applied', appliedAt: '2026-11-10', source: 'LinkedIn' }),
      makeApp({ status: 'interview', appliedAt: '2026-11-02', source: 'LinkedIn' }),
      makeApp({ status: 'rejected', appliedAt: '2026-10-20', source: '' }),
      makeApp({ status: 'accepted', appliedAt: '2026-10-01', source: 'Indeed' }),
    ];
    const stats = computeStats(apps, [], TODAY, PIPELINE);
    expect(stats.total).toBe(6);
    expect(stats.sent).toBe(4);
    expect(stats.active).toBe(2);
    expect(stats.responded).toBe(3);
    expect(stats.interviews).toBe(2);
    expect(stats.offers).toBe(1);
    expect(stats.responseRate).toBeCloseTo(0.75);
    expect(stats.interviewRate).toBeCloseTo(0.5);
    expect(stats.thisWeek).toBe(1);
    expect(stats.byColumn.find((c) => c.id === 'idea')?.count).toBe(1);
  });

  it("tient compte de l'historique (entretien passé puis refus) et du délai de réponse", () => {
    const app = makeApp({ status: 'rejected', appliedAt: '2026-10-01' });
    const events = [
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'interview', date: '2026-10-11T10:00' }),
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'rejected', date: '2026-10-20T10:00' }),
    ];
    const stats = computeStats([app], events, TODAY, PIPELINE);
    expect(stats.interviews).toBe(1);
    expect(stats.avgResponseDays).toBe(10);
  });

  it('compte les « Premiers tests » comme une réponse, sans entretien', () => {
    const app = makeApp({ status: 'screening', appliedAt: '2026-10-01' });
    const events = [
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'screening', date: '2026-10-06T10:00' }),
    ];
    const stats = computeStats([app], events, TODAY, PIPELINE);
    expect(stats.responded).toBe(1);
    expect(stats.responseRate).toBe(1);
    expect(stats.interviews).toBe(0);
    expect(stats.active).toBe(1);
    expect(stats.avgResponseDays).toBe(5);
  });

  it("compte un entretien planifié comme entretien obtenu", () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const stats = computeStats([app], [makeEvent({ applicationId: app.id, type: 'interview' })], TODAY, PIPELINE);
    expect(stats.interviews).toBe(1);
  });

  it("ignore l'historique antérieur à un retour en « Idée » ou « À postuler »", () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-11-19' });
    const change = (toStatus: 'rejected' | 'interview' | 'idea' | 'to_apply' | 'applied', date: string) =>
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus, date });
    const events = [
      change('rejected', '2026-11-19T23:47'),
      change('interview', '2026-11-19T23:48'),
      change('idea', '2026-11-19T23:48'),
      change('to_apply', '2026-11-20T13:01'),
      change('applied', '2026-11-21T16:59'),
    ];
    const stats = computeStats([app], events, TODAY, PIPELINE);
    expect(stats.responded).toBe(0);
    expect(stats.interviews).toBe(0);
    expect(stats.avgResponseDays).toBeNull();
  });

  it('conserve les événements postérieurs au dernier retour en arrière', () => {
    const app = makeApp({ status: 'rejected', appliedAt: '2026-11-19' });
    const events = [
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'interview', date: '2026-11-15T10:00' }),
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'to_apply', date: '2026-11-16T10:00' }),
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'applied', date: '2026-11-19T10:00' }),
      makeEvent({ applicationId: app.id, type: 'status_change', toStatus: 'interview', date: '2026-11-25T10:00' }),
    ];
    const stats = computeStats([app], events, TODAY, PIPELINE);
    expect(stats.interviews).toBe(1);
  });

  it('considère comme envoyée une candidature avec date même abandonnée', () => {
    expect(isSent(makeApp({ status: 'withdrawn', appliedAt: '2026-01-01' }), PIPELINE)).toBe(true);
    expect(isSent(makeApp({ status: 'withdrawn' }), PIPELINE)).toBe(false);
  });

  it('ne compte pas comme envoyée une offre refusée sans date de candidature (écartée au tri)', () => {
    expect(isSent(makeApp({ status: 'rejected' }), PIPELINE)).toBe(false);
    expect(isSent(makeApp({ status: 'rejected', appliedAt: '2026-01-01' }), PIPELINE)).toBe(true);
  });
});

describe('triagedDates', () => {
  const exit = (applicationId: string, toStatus: string, date: string, fromStatus = 'to_sort') =>
    makeEvent({ applicationId, type: 'status_change', fromStatus, toStatus, date });

  it('compte chaque offre sortie de « À trier », à la date de sa première sortie', () => {
    const app = makeApp({ status: 'to_apply' });
    const events = [exit(app.id, 'idea', '2026-11-10T09:00'), exit(app.id, 'to_sort', '2026-11-10T09:01', 'idea'), exit(app.id, 'to_apply', '2026-11-11T10:00')];
    expect(triagedDates([app], events, PIPELINE)).toEqual(['2026-11-10']);
  });

  it('ne compte ni une offre revenue à trier, ni deux fois la même offre, ni une offre jamais triée', () => {
    const back = makeApp({ status: 'to_sort' });
    const twinA = makeApp({ company: 'Acme', position: 'Stage data', status: 'idea' });
    const twinB = makeApp({ company: 'ACME', position: 'Stage Data', status: 'rejected' });
    const direct = makeApp({ status: 'applied' });
    const events = [
      exit(back.id, 'idea', '2026-11-10T09:00'), exit(back.id, 'to_sort', '2026-11-10T09:05', 'idea'),
      exit(twinA.id, 'idea', '2026-11-11T09:00'), exit(twinB.id, 'rejected', '2026-11-12T09:00'),
      exit(direct.id, 'applied', '2026-11-12T09:00', 'to_apply'),
    ];
    expect(triagedDates([back, twinA, twinB, direct], events, PIPELINE)).toEqual(['2026-11-11']);
  });

  it('compte le même poste dans deux villes comme deux offres', () => {
    const lyon = makeApp({ company: 'Acme', position: 'Stage data', location: 'Lyon', status: 'idea' });
    const paris = makeApp({ company: 'Acme', position: 'Stage data', location: 'Paris', status: 'idea' });
    const events = [exit(paris.id, 'idea', '2026-11-12T09:00'), exit(lyon.id, 'idea', '2026-11-11T09:00')];
    expect(triagedDates([lyon, paris], events, PIPELINE)).toEqual(['2026-11-11', '2026-11-12']);
  });

  it('alimente la série hebdomadaire et le compteur de la semaine', () => {
    const apps = [makeApp({ status: 'idea' }), makeApp({ status: 'rejected' })];
    const events = [exit(apps[0].id, 'idea', '2026-11-09T09:00'), exit(apps[1].id, 'rejected', '2026-11-02T09:00')];
    const stats = computeStats(apps, events, TODAY, PIPELINE);
    expect(stats.triagedThisWeek).toBe(1);
    expect(stats.triageWeekly.at(-2)?.count).toBe(1);
    expect(stats.sent).toBe(0);
  });
});

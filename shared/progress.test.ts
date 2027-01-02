import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeColumn, makeEvent } from '../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from './pipeline';
import { XP, computeProgress, levelOf, newlyUnlocked, type AchievementId, type Progress } from './progress';
import type { Application, ApplicationEvent } from './schema';

const TODAY = '2026-11-12';

const progressOf = (apps: Application[], events: ApplicationEvent[] = [], pipeline = PIPELINE) => computeProgress(apps, events, TODAY, pipeline);
const find = (progress: Progress, id: AchievementId) => progress.achievements.find((a) => a.id === id);
const moved = (app: Application, toStatus: string, date: string, fromStatus: string | null = null) =>
  makeEvent({ applicationId: app.id, type: 'status_change', fromStatus, toStatus, date: `${date}T10:00` });
const sentApps = (count: number) =>
  Array.from({ length: count }, (_, i) => makeApp({ status: 'applied', appliedAt: `2026-10-${String(i + 1).padStart(2, '0')}` }));

describe('niveaux', () => {
  it('demandent chacun 50 XP de plus que le précédent', () => {
    expect(levelOf(0)).toEqual({ level: 1, levelXp: 0, levelSize: 50 });
    expect(levelOf(49)).toEqual({ level: 1, levelXp: 49, levelSize: 50 });
    expect(levelOf(50)).toEqual({ level: 2, levelXp: 0, levelSize: 100 });
    expect(levelOf(557)).toEqual({ level: 5, levelXp: 57, levelSize: 250 });
  });
});

describe('XP', () => {
  it('une proposition vaut quatre entretiens, une offre acceptée au moins 200', () => {
    expect(XP.offered).toBe(4 * XP.interviewed);
    expect(XP.accepted).toBeGreaterThanOrEqual(200);
  });

  it('commence au niveau 1 sans aucun succès', () => {
    const progress = progressOf([]);
    expect(progress).toMatchObject({ xp: 0, level: 1 });
    expect(progress.achievements.every((a) => a.count === 0 && a.date === null)).toBe(true);
  });

  it('ne donne rien pour une offre seulement repérée ou écartée avant l’envoi', () => {
    expect(progressOf([makeApp({ status: 'idea' }), makeApp({ status: 'rejected' })]).xp).toBe(0);
  });

  it('additionne chaque étape franchie, une seule fois par candidature', () => {
    const app = makeApp({ status: 'accepted', appliedAt: '2026-10-01' });
    const events = [
      moved(app, 'applied', '2026-10-01', 'to_sort'), moved(app, 'interview', '2026-10-10'),
      makeEvent({ applicationId: app.id, type: 'interview', date: '2026-10-15T10:00' }),
      moved(app, 'offer', '2026-10-20'), moved(app, 'accepted', '2026-10-25'),
    ];
    expect(progressOf([app], events).xp).toBe(1 + 10 + 10 + 25 + 100 + 200);
  });

  it('un refus rapporte autant qu’une autre réponse', () => {
    const rejected = progressOf([makeApp({ status: 'rejected', appliedAt: '2026-10-01' })]);
    const answered = progressOf([makeApp({ status: 'screening', appliedAt: '2026-10-01' })]);
    expect(rejected.xp).toBe(20);
    expect(answered.xp).toBe(rejected.xp);
  });

  it('compte une relance faite, pas une relance prévue', () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const followUp = (date: string) => makeEvent({ applicationId: app.id, type: 'follow_up', date });
    expect(progressOf([app], [followUp(`${TODAY}T18:00`), followUp('2026-11-20')]).xp).toBe(15);
  });

  it('un retour en prospection annule les réponses et les entretiens, pas l’envoi', () => {
    const app = makeApp({ status: 'to_apply', appliedAt: '2026-10-01' });
    expect(progressOf([app], [moved(app, 'interview', '2026-10-10'), moved(app, 'to_apply', '2026-10-11')]).xp).toBe(10);
  });

  it('suit la phase des colonnes personnalisées', () => {
    const pipeline = createPipeline([...DEFAULT_COLUMNS, makeColumn({ id: 'c-oral', phase: 'interview' })]);
    expect(progressOf([makeApp({ status: 'c-oral', appliedAt: '2026-10-01' })], [], pipeline).xp).toBe(45);
  });
});

describe('succès', () => {
  it('un palier est daté du jour où il a été atteint', () => {
    const progress = progressOf(sentApps(12));
    expect(find(progress, 'sent-1')).toMatchObject({ count: 1, date: '2026-10-01' });
    expect(find(progress, 'sent-10')).toMatchObject({ count: 10, date: '2026-10-10' });
    expect(find(progress, 'sent-25')).toMatchObject({ count: 12, goal: 25, date: null });
  });

  it('sans date connue, le succès est obtenu mais pas daté', () => {
    expect(find(progressOf([makeApp({ status: 'interview', appliedAt: '2026-10-01' })]), 'interviewed-1')).toMatchObject({ count: 1, goal: 1, date: null });
  });

  it('un entretien à venir est daté du jour où il a été obtenu', () => {
    const app = makeApp({ status: 'interview', appliedAt: '2026-10-01' });
    const events = [makeEvent({ applicationId: app.id, type: 'interview', date: '2026-12-01T10:00', createdAt: '2026-11-05T10:00:00.000Z' })];
    expect(find(progressOf([app], events), 'interviewed-1')?.date).toBe('2026-11-05');
  });

  it('distingue le refus de l’entreprise et la proposition refusée', () => {
    const rejected = makeApp({ status: 'rejected', appliedAt: '2026-10-01' });
    const declined = makeApp({ status: 'withdrawn', appliedAt: '2026-10-02' });
    const dropped = makeApp({ status: 'withdrawn', appliedAt: '2026-10-03' });
    const progress = progressOf([rejected, declined, dropped], [
      moved(rejected, 'rejected', '2026-10-09'), moved(declined, 'offer', '2026-10-20'), moved(declined, 'withdrawn', '2026-10-22'), moved(dropped, 'withdrawn', '2026-10-05'),
    ]);
    expect(find(progress, 'rejected-1')).toMatchObject({ count: 1, date: '2026-10-09' });
    expect(find(progress, 'declined-1')).toMatchObject({ count: 1, date: '2026-10-22' });
  });

  it('compte l’entretien d’une candidature créée directement à cette étape, puis abandonnée', () => {
    const app = makeApp({ status: 'withdrawn', appliedAt: '2026-10-01' });
    const created = makeEvent({ applicationId: app.id, type: 'created', toStatus: 'interview', date: '2026-10-20T10:00' });
    const progress = progressOf([app], [created, moved(app, 'withdrawn', '2026-10-22', 'interview')]);
    expect(find(progress, 'interviewed-1')).toMatchObject({ count: 1 });
    expect(find(progress, 'declined-1')).toMatchObject({ count: 1, date: '2026-10-22' });
  });

  it('sans colonne pour les propositions, une offre acceptée puis refusée obtient les deux succès', () => {
    const app = makeApp({ status: 'withdrawn', appliedAt: '2026-10-01' });
    const progress = progressOf([app], [moved(app, 'accepted', '2026-10-20'), moved(app, 'withdrawn', '2026-10-22')], createPipeline(DEFAULT_COLUMNS));
    expect(find(progress, 'offered-1')).toMatchObject({ count: 1, date: '2026-10-20' });
    expect(find(progress, 'declined-1')).toMatchObject({ count: 1, date: '2026-10-22' });
  });

  it('repère les succès obtenus entre deux lectures', () => {
    const [before, after] = [progressOf(sentApps(9)), progressOf(sentApps(10))];
    expect(newlyUnlocked(before, after)).toEqual(['sent-10']);
    expect(newlyUnlocked(after, before)).toEqual([]);
  });
});

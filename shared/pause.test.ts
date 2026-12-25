import { describe, expect, it } from 'vitest';
import { makeApp, makeEvent, PIPELINE } from '../test/fixtures';
import { activePause, endPause, overdueSince, pausedDays, pausedWeek, startPause } from './pause';
import { computeReminders } from './rules';
import { pauseSchema } from './schema';

const WEEK = { from: '2026-03-10', resumeOn: '2026-03-17' };

describe('pause', () => {
  it('commence le premier jour et s’arrête au jour de reprise', () => {
    expect(activePause([WEEK], '2026-03-09')).toBeNull();
    expect(activePause([WEEK], '2026-03-10')).toBe(WEEK);
    expect(activePause([WEEK], '2026-03-16')).toBe(WEEK);
    expect(activePause([WEEK], '2026-03-17')).toBeNull();
  });

  it('ne compte pas deux fois des pauses qui se chevauchent', () => {
    const overlap = { from: '2026-03-14', resumeOn: '2026-03-20' };
    expect(pausedDays([overlap, WEEK], '2026-03-01', '2026-04-01')).toBe(10);
    expect(pausedDays([WEEK], '2026-03-12', '2026-03-14')).toBe(2);
    expect(pausedDays([WEEK], '2026-03-20', '2026-03-10')).toBe(0);
  });

  it('retire les jours de pause du retard', () => {
    expect(overdueSince('2026-03-12', '2026-03-17', [WEEK])).toBe(0);
    expect(overdueSince('2026-03-08', '2026-03-17', [WEEK])).toBe(2);
    expect(overdueSince('2026-03-20', '2026-03-17', [WEEK])).toBe(-3);
  });

  it('repère une semaine entamée par une pause', () => {
    expect(pausedWeek([WEEK], '2026-03-09')).toBe(true);
    expect(pausedWeek([WEEK], '2026-03-23')).toBe(false);
  });

  it('se raccourcit, s’annule le jour même et se remplace', () => {
    expect(endPause([WEEK], '2026-03-12')).toEqual([{ from: '2026-03-10', resumeOn: '2026-03-12' }]);
    expect(endPause([WEEK], '2026-03-10')).toEqual([]);
    expect(endPause([WEEK], '2026-04-01')).toEqual([WEEK]);
    expect(startPause([WEEK], '2026-03-12', '2026-03-30')).toEqual([
      { from: '2026-03-10', resumeOn: '2026-03-12' }, { from: '2026-03-12', resumeOn: '2026-03-30' },
    ]);
  });

  it('refuse une reprise avant le début', () => {
    expect(pauseSchema.safeParse({ from: '2026-03-10', resumeOn: '2026-03-10' }).success).toBe(false);
  });
});

describe('rappels et pause', () => {
  const planned = makeApp({ status: 'idea', nextActionAt: '2026-03-12', nextAction: 'Appeler' });
  const sent = makeApp({ status: 'applied', appliedAt: '2026-03-01' });
  const closing = makeApp({ status: 'idea', deadline: '2026-03-14' });
  const reminders = (today: string) => computeReminders([planned, sent, closing], today, 10, [makeEvent({ applicationId: sent.id })], PIPELINE, 'fr', [WEEK]);

  it('se taisent pendant la pause', () => {
    expect(reminders('2026-03-15')).toEqual([]);
  });

  it('reprennent sans retard, sauf pour une date limite vraiment passée', () => {
    const byId = new Map(reminders('2026-03-17').map((r) => [r.application.id, r.overdueDays]));
    expect(byId.get(planned.id)).toBe(0);
    expect(byId.get(sent.id)).toBe(0);
    expect(byId.get(closing.id)).toBe(3);
  });
});

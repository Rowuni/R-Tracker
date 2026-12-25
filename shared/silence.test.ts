import { describe, expect, it } from 'vitest';
import { makeApp, makeEvent, PIPELINE } from '../test/fixtures';
import { addDays } from './dates';
import type { Application, ApplicationEvent } from './schema';
import { longSilence, usualDelay } from './silence';

const START = '2026-01-01';

function answered(delays: number[]): { apps: Application[]; events: ApplicationEvent[] } {
  const apps = delays.map(() => makeApp({ status: 'rejected', appliedAt: START }));
  const events = apps.map((app, i) =>
    makeEvent({ applicationId: app.id, type: 'status_change', fromStatus: 'applied', toStatus: 'rejected', date: addDays(START, delays[i]!) }));
  return { apps, events };
}

describe('délai habituel de réponse', () => {
  it('ne dit rien avant dix réponses', () => {
    const { apps, events } = answered([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(usualDelay(apps, events, PIPELINE)).toBeNull();
  });

  it('couvre neuf réponses sur dix, sans se laisser tirer par la plus tardive', () => {
    const { apps, events } = answered([1, 2, 3, 4, 5, 6, 7, 8, 19, 90]);
    expect(usualDelay(apps, events, PIPELINE)).toEqual({ days: 19, responses: 10 });
  });
});

describe('silence qui dure', () => {
  const usual = { days: 19, responses: 10 };
  const waiting = makeApp({ status: 'applied', appliedAt: START });

  it('se signale au-delà du délai habituel seulement', () => {
    expect(longSilence(waiting, [], usual, 10, addDays(START, 19), PIPELINE)).toBeNull();
    expect(longSilence(waiting, [], usual, 10, addDays(START, 35), PIPELINE)).toBe(35);
  });

  it('attend l’effet d’une relance récente', () => {
    const followUp = makeEvent({ applicationId: waiting.id, type: 'follow_up', date: addDays(START, 30) });
    expect(longSilence(waiting, [followUp], usual, 10, addDays(START, 35), PIPELINE)).toBeNull();
    expect(longSilence(waiting, [followUp], usual, 10, addDays(START, 40), PIPELINE)).toBe(40);
  });

  it('se tait après un appel récent ou quand une réponse est promise', () => {
    const call = makeEvent({ applicationId: waiting.id, type: 'call', date: `${addDays(START, 30)}T10:00` });
    expect(longSilence(waiting, [call], usual, 10, addDays(START, 35), PIPELINE)).toBeNull();
    const promised = { ...waiting, nextActionAt: addDays(START, 40) };
    expect(longSilence(promised, [], usual, 10, addDays(START, 40), PIPELINE)).toBeNull();
    expect(longSilence(promised, [], usual, 10, addDays(START, 41), PIPELINE)).toBe(41);
  });

  it('ignore une candidature déjà répondue ou sans repère', () => {
    expect(longSilence({ ...waiting, status: 'interview' }, [], usual, 10, addDays(START, 35), PIPELINE)).toBeNull();
    expect(longSilence(waiting, [], null, 10, addDays(START, 35), PIPELINE)).toBeNull();
    expect(longSilence({ ...waiting, appliedAt: null }, [], usual, 10, addDays(START, 35), PIPELINE)).toBeNull();
  });
});

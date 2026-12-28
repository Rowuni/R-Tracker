import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeEvent } from '../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from './pipeline';
import { computeReminders } from './rules';
import type { Application, ApplicationEvent } from './schema';
import { findToSend, type TodoReminders } from './to-send';

const TODAY = '2026-11-12';
const NONE: TodoReminders = { shown: [], hidden: [] };

const ready = (overrides: Partial<Application> = {}) => makeApp({ status: 'to_apply', ...overrides });
const names = (apps: readonly Application[]) => apps.map((a) => a.company);
const toSend = (apps: readonly Application[], todo = NONE, pipeline = PIPELINE, events: readonly ApplicationEvent[] = []) =>
  findToSend(apps, events, TODAY, todo, pipeline);
const remindersOf = (apps: readonly Application[]) => computeReminders(apps, TODAY, 7, [], PIPELINE);
const without = (...ids: string[]) => createPipeline(DEFAULT_COLUMNS.filter((c) => !ids.includes(c.id)));

describe('findToSend : offres à envoyer', () => {
  it('ne garde que la dernière colonne avant l’envoi', () => {
    const apps = [ready({ company: 'Prête' }), makeApp({ status: 'to_sort' }), makeApp({ status: 'idea' }), makeApp({ status: 'applied' })];
    expect(names(toSend(apps).offers)).toEqual(['Prête']);
  });

  it('classe par date limite, puis intérêt, puis ancienneté ; une date passée vient en dernier', () => {
    const apps = [
      ready({ company: 'Passée', deadline: '2026-10-01', interest: 5 }),
      ready({ company: 'Récente', interest: 4, createdAt: '2026-11-02T10:00:00.000Z' }),
      ready({ company: 'Ancienne', interest: 4, createdAt: '2026-11-01T10:00:00.000Z' }),
      ready({ company: 'Favorite', interest: 5 }),
      ready({ company: 'Décembre', deadline: '2026-12-20', interest: 1 }),
      ready({ company: 'Novembre', deadline: '2026-11-25', interest: 1 }),
    ];
    expect(names(toSend(apps).offers)).toEqual(['Novembre', 'Décembre', 'Favorite', 'Ancienne', 'Récente', 'Passée']);
  });

  it('ne répète pas une offre déjà rappelée, ni une offre avec une action prévue', () => {
    const apps = [
      ready({ company: 'Bientôt close', deadline: '2026-11-14' }),
      ready({ company: 'Planifiée', nextActionAt: '2026-12-30' }),
      ready({ company: 'Libre' }),
    ];
    expect(names(toSend(apps, { shown: remindersOf(apps), hidden: [] }).offers)).toEqual(['Libre']);
  });

  it('garde une offre dont le rappel ne tient pas dans « À faire », même avec une action prévue', () => {
    const apps = [
      ready({ company: 'Libre', interest: 5 }),
      ready({ company: 'Planifiée et bientôt close', deadline: '2026-11-14', nextActionAt: '2026-12-30' }),
      ready({ company: 'Bientôt close', deadline: '2026-11-13' }),
    ];
    expect(names(toSend(apps, { shown: [], hidden: remindersOf(apps) }).offers)).toEqual(['Bientôt close', 'Planifiée et bientôt close', 'Libre']);
  });

  it('ne montre rien quand « À trier » est la seule colonne avant l’envoi', () => {
    const apps = [makeApp({ status: 'to_sort' })];
    expect(toSend(apps, NONE, without('idea', 'to_apply'))).toEqual({ offers: [], idea: null });
  });
});

describe('findToSend : idée à reprendre', () => {
  const idea = (company: string, updatedAt: string, overrides: Partial<Application> = {}) => makeApp({ company, status: 'idea', updatedAt, ...overrides });

  it('propose la plus ancienne, à partir de trois semaines sans modification', () => {
    const recent = idea('Récente', '2026-10-23T10:00:00.000Z');
    expect(toSend([recent]).idea).toBeNull();
    const due = idea('Trois semaines', '2026-10-22T10:00:00.000Z');
    const older = idea('Plus ancienne', '2026-09-01T10:00:00.000Z');
    expect(toSend([recent, due]).idea?.company).toBe('Trois semaines');
    expect(toSend([recent, due, older]).idea?.company).toBe('Plus ancienne');
    const sameDay = idea('Même jour, plus tôt', '2026-09-01T09:00:00.000Z');
    expect(toSend([older, sameDay]).idea?.company).toBe('Même jour, plus tôt');
  });

  it('laisse de côté une idée reportée ou déjà rappelée', () => {
    const old = '2026-09-01T10:00:00.000Z';
    const apps = [idea('Reportée', old, { nextActionAt: '2026-12-12' }), idea('Rappelée', old, { deadline: '2026-11-14' })];
    expect(toSend(apps, { shown: remindersOf(apps), hidden: [] }).idea).toBeNull();
  });

  it('compte un échange noté dans le suivi comme un changement', () => {
    const called = idea('Appelée', '2026-09-01T10:00:00.000Z');
    const quiet = idea('Oubliée', '2026-09-20T10:00:00.000Z');
    const on = (date: string, createdAt: string) => [makeEvent({ applicationId: called.id, type: 'call', date, createdAt })];
    const recent = on('2026-11-11T15:00', '2026-11-11T15:05:00.000Z');
    expect(toSend([called], NONE, PIPELINE, recent).idea).toBeNull();
    expect(toSend([called, quiet], NONE, PIPELINE, recent).idea?.company).toBe('Oubliée');
    // Un échange ancien, noté hier.
    expect(toSend([called], NONE, PIPELINE, on('2026-09-02T15:00', '2026-11-11T15:05:00.000Z')).idea).toBeNull();
    // Un échange ancien ne relance pas le délai, mais change l'ordre.
    const old = on('2026-10-01T15:00', '2026-10-01T15:05:00.000Z');
    expect(toSend([called], NONE, PIPELINE, old).idea?.company).toBe('Appelée');
    expect(toSend([called, quiet], NONE, PIPELINE, old).idea?.company).toBe('Oubliée');
  });

  it('suit les phases : une colonne ajoutée compte, « À trier » jamais', () => {
    const old = '2026-09-01T10:00:00.000Z';
    const columns = [...DEFAULT_COLUMNS, { ...DEFAULT_COLUMNS[1], id: 'c-perso', label: 'À creuser', position: 1.5 }];
    expect(toSend([idea('Perso', old, { status: 'c-perso' })], NONE, createPipeline(columns)).idea?.company).toBe('Perso');
    expect(toSend([idea('À trier', old, { status: 'to_sort' })]).idea).toBeNull();
  });
});

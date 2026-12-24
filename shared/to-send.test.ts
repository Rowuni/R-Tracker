import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp } from '../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from './pipeline';
import { computeReminders } from './rules';
import type { Application } from './schema';
import { findToSend } from './to-send';

const TODAY = '2026-11-12';
const NONE: ReadonlySet<string> = new Set();

const ready = (overrides: Partial<Application> = {}) => makeApp({ status: 'to_apply', ...overrides });
const names = (apps: readonly Application[]) => apps.map((a) => a.company);
const without = (...ids: string[]) => createPipeline(DEFAULT_COLUMNS.filter((c) => !ids.includes(c.id)));

describe('findToSend : offres à envoyer', () => {
  it('ne garde que la dernière colonne avant l’envoi', () => {
    const apps = [ready({ company: 'Prête' }), makeApp({ status: 'to_sort' }), makeApp({ status: 'idea' }), makeApp({ status: 'applied' })];
    expect(names(findToSend(apps, TODAY, NONE, PIPELINE).offers)).toEqual(['Prête']);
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
    expect(names(findToSend(apps, TODAY, NONE, PIPELINE).offers)).toEqual(['Novembre', 'Décembre', 'Favorite', 'Ancienne', 'Récente', 'Passée']);
  });

  it('ne répète pas une offre déjà rappelée, ni une offre avec une action prévue', () => {
    const apps = [
      ready({ company: 'Bientôt close', deadline: '2026-11-14' }),
      ready({ company: 'Planifiée', nextActionAt: '2026-12-30' }),
      ready({ company: 'Libre' }),
    ];
    const reminded = new Set(computeReminders(apps, TODAY, 7, [], PIPELINE).map((r) => r.application.id));
    expect(names(findToSend(apps, TODAY, reminded, PIPELINE).offers)).toEqual(['Libre']);
  });

  it('ne montre rien quand « À trier » est la seule colonne avant l’envoi', () => {
    const apps = [makeApp({ status: 'to_sort' })];
    expect(findToSend(apps, TODAY, NONE, without('idea', 'to_apply'))).toEqual({ offers: [], idea: null });
  });
});

describe('findToSend : idée à reprendre', () => {
  const idea = (company: string, updatedAt: string, overrides: Partial<Application> = {}) => makeApp({ company, status: 'idea', updatedAt, ...overrides });

  it('propose la plus ancienne, à partir de trois semaines sans modification', () => {
    const recent = idea('Récente', '2026-10-23T10:00:00.000Z');
    expect(findToSend([recent], TODAY, NONE, PIPELINE).idea).toBeNull();
    const due = idea('Trois semaines', '2026-10-22T10:00:00.000Z');
    const older = idea('Plus ancienne', '2026-09-01T10:00:00.000Z');
    expect(findToSend([recent, due], TODAY, NONE, PIPELINE).idea?.company).toBe('Trois semaines');
    expect(findToSend([recent, due, older], TODAY, NONE, PIPELINE).idea?.company).toBe('Plus ancienne');
  });

  it('laisse de côté une idée reportée ou déjà rappelée', () => {
    const old = '2026-09-01T10:00:00.000Z';
    const reminded = idea('Rappelée', old);
    const apps = [idea('Reportée', old, { nextActionAt: '2026-12-12' }), reminded];
    expect(findToSend(apps, TODAY, new Set([reminded.id]), PIPELINE).idea).toBeNull();
  });

  it('suit les phases : une colonne ajoutée compte, « À trier » jamais', () => {
    const old = '2026-09-01T10:00:00.000Z';
    const columns = [...DEFAULT_COLUMNS, { ...DEFAULT_COLUMNS[1], id: 'c-perso', label: 'À creuser', position: 1.5 }];
    expect(findToSend([idea('Perso', old, { status: 'c-perso' })], TODAY, NONE, createPipeline(columns)).idea?.company).toBe('Perso');
    expect(findToSend([idea('À trier', old, { status: 'to_sort' })], TODAY, NONE, PIPELINE).idea).toBeNull();
  });
});

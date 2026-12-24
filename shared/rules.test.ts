import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp, makeColumn, makeEvent } from '../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from './pipeline';
import { applyStatusRules, computeReminders, findUnanswered, postponedAction } from './rules';
import { APPLICATION_DEFAULTS, NEXT_ACTION_MAX, withApplicationDefaults } from './schema';

const TODAY = '2026-11-12';

describe('applyStatusRules', () => {
  const base = { ...APPLICATION_DEFAULTS, company: 'Acme', status: 'idea' };

  it('renseigne la date de candidature au passage en Postulée', () => {
    const next = applyStatusRules(base, { ...base, status: 'applied' }, TODAY, PIPELINE);
    expect(next.appliedAt).toBe(TODAY);
  });

  it('renseigne la date à la création directe dans un statut envoyé', () => {
    expect(applyStatusRules(null, { ...base, status: 'interview' }, TODAY, PIPELINE).appliedAt).toBe(TODAY);
  });

  it('ne touche pas une date existante ni les statuts amont', () => {
    expect(applyStatusRules(base, { ...base, status: 'applied', appliedAt: '2026-10-01' }, TODAY, PIPELINE).appliedAt).toBe('2026-10-01');
    expect(applyStatusRules(base, { ...base, status: 'to_apply' }, TODAY, PIPELINE).appliedAt).toBeNull();
  });

  it('n’invente pas de date pour une offre écartée avant l’envoi', () => {
    expect(applyStatusRules(base, { ...base, status: 'rejected' }, TODAY, PIPELINE).appliedAt).toBeNull();
    const applied = { ...base, status: 'applied', appliedAt: null };
    expect(applyStatusRules(applied, { ...applied, status: 'rejected' }, TODAY, PIPELINE).appliedAt).toBe(TODAY);
  });

  it('ne fait rien si le statut ne change pas', () => {
    const applied = { ...base, status: 'applied' as const };
    expect(applyStatusRules(applied, { ...applied, notes: 'x' }, TODAY, PIPELINE).appliedAt).toBeNull();
  });

  it('efface le report d’une idée quand elle change de colonne : la relance normale revient', () => {
    for (const nextAction of ['Reprendre cette idée ?', 'Revisit this idea?']) {
      const postponed = makeApp({ status: 'idea', nextActionAt: '2026-12-01', nextAction });
      expect(applyStatusRules(postponed, { ...postponed, status: 'to_apply' }, TODAY, PIPELINE)).toMatchObject({ nextActionAt: null, nextAction: '' });
      const sent = { ...postponed, ...applyStatusRules(postponed, { ...postponed, status: 'applied' }, TODAY, PIPELINE) };
      expect(sent).toMatchObject({ appliedAt: TODAY, nextActionAt: null, nextAction: '' });
      expect(computeReminders([sent], '2026-11-25', 10, [], PIPELINE).map((r) => r.kind)).toEqual(['follow_up']);
    }
  });

  it('garde le report sans changement de colonne, et toute action choisie par l’utilisateur', () => {
    const postponed = makeApp({ status: 'idea', nextActionAt: '2026-12-01', nextAction: 'Reprendre cette idée ?' });
    expect(applyStatusRules(postponed, { ...postponed, notes: 'x' }, TODAY, PIPELINE).nextActionAt).toBe('2026-12-01');
    expect(applyStatusRules(postponed, { ...postponed, status: 'applied', nextActionAt: '2026-11-20' }, TODAY, PIPELINE).nextActionAt).toBe('2026-11-20');
    const planned = { ...postponed, nextAction: 'Appeler Camille' };
    expect(applyStatusRules(planned, { ...planned, status: 'applied' }, TODAY, PIPELINE)).toMatchObject({ nextActionAt: '2026-12-01', nextAction: 'Appeler Camille' });
  });

  it('rend son texte à une idée reportée qui avait déjà une action, sans la date du report', () => {
    for (const lang of ['fr', 'en'] as const) {
      const postponed = makeApp({ status: 'idea', nextActionAt: '2026-12-01', nextAction: postponedAction('Appeler Camille', lang) });
      const sent = { ...postponed, ...applyStatusRules(postponed, { ...postponed, status: 'applied' }, TODAY, PIPELINE) };
      expect(sent).toMatchObject({ nextActionAt: null, nextAction: 'Appeler Camille' });
      expect(computeReminders([sent], '2026-11-25', 10, [], PIPELINE).map((r) => r.kind)).toEqual(['follow_up']);
    }
  });
});

describe('postponedAction', () => {
  it('annonce le report devant le texte de l’utilisateur', () => {
    expect(postponedAction('', 'fr')).toBe('Reprendre cette idée ?');
    expect(postponedAction('', 'en')).toBe('Revisit this idea?');
    expect(postponedAction('Appeler Camille', 'fr')).toBe('Reprendre cette idée ? Appeler Camille');
  });

  it('ne se répète pas au report suivant, même après un changement de langue', () => {
    const once = postponedAction('Appeler Camille', 'fr');
    expect(postponedAction(once, 'fr')).toBe(once);
    expect(postponedAction(once, 'en')).toBe(once);
  });

  it('garde seul un texte trop long pour être précédé du report', () => {
    const long = 'x'.repeat(NEXT_ACTION_MAX);
    expect(postponedAction(long, 'fr')).toBe(long);
  });
});

describe('withApplicationDefaults', () => {
  it('complète les champs manquants et ignore les undefined', () => {
    const data = withApplicationDefaults({ company: 'Acme', position: undefined, interest: 5 }, 'idea');
    expect(data.position).toBe('');
    expect(data.interest).toBe(5);
    expect(data.status).toBe('idea');
  });
});

describe('computeReminders', () => {
  it('suit la phase des colonnes personnalisées, pas leur identifiant', () => {
    const pipeline = createPipeline([...DEFAULT_COLUMNS, makeColumn({ id: 'c-envoi', phase: 'sent' }), makeColumn({ id: 'c-fin', phase: 'rejected' })]);
    const waiting = makeApp({ status: 'c-envoi', appliedAt: '2026-11-01' });
    const closed = makeApp({ status: 'c-fin', appliedAt: '2026-11-01', nextActionAt: TODAY });
    expect(computeReminders([waiting, closed], TODAY, 10, [], pipeline).map((r) => r.application.id)).toEqual([waiting.id]);
  });

  it('suggère une relance après le délai sans réponse', () => {
    const due = makeApp({ status: 'applied', appliedAt: '2026-11-01' });
    const recent = makeApp({ status: 'applied', appliedAt: '2026-11-10' });
    const reminders = computeReminders([due, recent], TODAY, 10, [], PIPELINE);
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({ kind: 'follow_up', dueDate: '2026-11-11', overdueDays: 1 });
    expect(reminders[0].reason).toContain('11 j');
  });

  it('priorise les actions planifiées (en retard, du jour, à venir sous 7 j)', () => {
    const late = makeApp({ status: 'interview', nextActionAt: '2026-11-05', nextAction: 'Envoyer remerciements' });
    const soon = makeApp({ status: 'idea', nextActionAt: '2026-11-15' });
    const far = makeApp({ status: 'applied', appliedAt: '2026-01-01', nextActionAt: '2026-12-30' });
    const reminders = computeReminders([soon, far, late], TODAY, 10, [], PIPELINE);
    expect(reminders.map((r) => r.application.id)).toEqual([late.id, soon.id]);
    expect(reminders[0].reason).toBe('Envoyer remerciements');
    expect(reminders[1]).toMatchObject({ kind: 'scheduled', overdueDays: -3, reason: 'Action prévue' });
  });

  it('ignore les candidatures clôturées', () => {
    const closed = makeApp({ status: 'rejected', nextActionAt: '2026-11-01' });
    expect(computeReminders([closed], TODAY, 10, [], PIPELINE)).toEqual([]);
  });

  it("se base sur la date d'ajout quand la date de candidature est inconnue (import)", () => {
    const imported = makeApp({ status: 'applied', appliedAt: null, createdAt: '2026-10-20T10:00:00.000Z' });
    const fresh = makeApp({ status: 'applied', appliedAt: null, createdAt: '2026-11-10T10:00:00.000Z' });
    const reminders = computeReminders([imported, fresh], TODAY, 10, [], PIPELINE);
    expect(reminders.map((r) => r.application.id)).toEqual([imported.id]);
  });

  it('repart de la dernière relance consignée, même sans changement de statut', () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-09-01' });
    expect(computeReminders([app], TODAY, 10, [], PIPELINE)).toHaveLength(1);

    const events = [
      makeEvent({ applicationId: app.id, type: 'follow_up', date: '2026-11-08T09:00' }),
      makeEvent({ applicationId: 'autre', type: 'follow_up', date: '2026-11-12T09:00' }),
    ];
    expect(computeReminders([app], TODAY, 10, events, PIPELINE)).toEqual([]);
    const [later] = computeReminders([app], '2026-11-20', 10, events, PIPELINE);
    expect(later).toMatchObject({ dueDate: '2026-11-18', overdueDays: 2 });
    expect(later.reason).toContain('Relancée il y a 12 j');
  });

  it("une relance d'une candidature encore « Postulée » repousse aussi le rappel", () => {
    const app = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const events = [makeEvent({ applicationId: app.id, type: 'follow_up', date: '2026-11-11' })];
    expect(computeReminders([app], TODAY, 10, events, PIPELINE)).toEqual([]);
  });
});

describe('computeReminders : date limite de candidature', () => {
  it('rappelle une date limite proche ou tout juste passée, pour une offre pas encore envoyée', () => {
    const soon = makeApp({ status: 'to_apply', deadline: '2026-11-15' });
    const passed = makeApp({ status: 'idea', deadline: '2026-11-10' });
    const far = makeApp({ status: 'idea', deadline: '2026-12-20' });
    const old = makeApp({ status: 'idea', deadline: '2026-10-01' });
    const sent = makeApp({ status: 'applied', appliedAt: TODAY, deadline: '2026-11-13' });
    const reminders = computeReminders([soon, passed, far, old, sent], TODAY, 10, [], PIPELINE);
    expect(reminders.map((r) => [r.application.id, r.kind, r.overdueDays])).toEqual([
      [passed.id, 'deadline', 2],
      [soon.id, 'deadline', -3],
    ]);
    expect(reminders[1]?.reason).toContain('3');
  });

  it('garde le rappel le plus pressant quand une action est aussi prévue', () => {
    const app = makeApp({ status: 'to_apply', deadline: '2026-11-13', nextActionAt: '2026-11-18', nextAction: 'Relire le CV' });
    const [reminder] = computeReminders([app], TODAY, 10, [], PIPELINE);
    expect(reminder).toMatchObject({ kind: 'deadline', dueDate: '2026-11-13' });
  });
});

describe('findUnanswered', () => {
  it('repère les candidatures envoyées restées sans nouvelles depuis le délai', () => {
    const silent = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const followedUp = makeApp({ status: 'applied', appliedAt: '2026-10-01' });
    const recent = makeApp({ status: 'applied', appliedAt: '2026-11-01' });
    const answered = makeApp({ status: 'interview', appliedAt: '2026-09-01' });
    const events = [makeEvent({ applicationId: followedUp.id, type: 'follow_up', date: '2026-11-05T09:00' })];
    const found = findUnanswered([silent, followedUp, recent, answered], events, TODAY, 28, PIPELINE);
    expect(found.map((u) => [u.application.id, u.silentDays])).toEqual([[silent.id, 42]]);
  });

  it('ne propose rien quand le délai vaut 0 (fonction désactivée)', () => {
    const silent = makeApp({ status: 'applied', appliedAt: '2026-01-01' });
    expect(findUnanswered([silent], [], TODAY, 0, PIPELINE)).toEqual([]);
  });
});

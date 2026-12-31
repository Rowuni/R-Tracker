import { describe, expect, it } from 'vitest';
import { createPipeline } from '@shared/pipeline';
import type { Reminder } from '@shared/rules';
import { PIPELINE, makeApp } from '../../test/fixtures';
import { groupCompanies, hasClosedFile, isOver } from './companies';
import { DUCKLINGS, computeQuests, readyToSend, type QuestInput } from './quests';
import { settleCity, type City, type Resident } from './world/addresses';
import { FAR_LOTS, KERB, SHORE_LINE, SERVICE_SITES, createLayout, doorstep, toSegment, type Lot } from './world/layout';
import { STREET, Surfaces, SIDEWALK, WALK } from './world/surfaces';
import { createTerrain } from './world/terrain';

const TODAY = '2026-11-12';
const ready = PIPELINE.ready.id;
const phaseColumn = (phase: string) => PIPELINE.columns.find((c) => c.phase === phase)!.id;

describe('entreprises', () => {
  /** Une colonne par étape, « Sans réponse » comprise. */
  const COMPLETE = createPipeline([...PIPELINE.columns, { ...PIPELINE.columns[0], id: 'sans-nouvelle', label: 'Sans nouvelle', phase: 'ghosted', position: 50 }]);
  it('réunit les candidatures d’une même entreprise, écrite de plusieurs façons', () => {
    const companies = groupCompanies([
      makeApp({ company: 'Hélio Mobilité', createdAt: '2026-10-02T10:00:00.000Z' }),
      makeApp({ company: 'helio mobilite', createdAt: '2026-10-03T10:00:00.000Z' }),
      makeApp({ company: 'Talweg', createdAt: '2026-10-01T10:00:00.000Z' }),
    ], PIPELINE);
    expect(companies.map((c) => [c.name, c.applications.length])).toEqual([['Talweg', 1], ['Hélio Mobilité', 2]]);
  });

  it('traverse le pont quand plus rien n’est en cours', () => {
    const over = (...phases: string[]) => isOver(groupCompanies(phases.map((phase) => makeApp({ company: 'Talweg', status: phaseColumn(phase) })), PIPELINE)[0]);
    expect(over('rejected', 'withdrawn')).toBe(true);
    expect(over('rejected', 'sent')).toBe(false);
  });

  it('ouvre le pont au premier refus ou abandon, même si l’entreprise a encore une candidature en cours', () => {
    const open = (...phases: string[]) => hasClosedFile(groupCompanies(phases.map((phase) => makeApp({ company: 'Talweg', status: phaseColumn(phase) })), PIPELINE));
    expect(open()).toBe(false);
    expect(open('sent', 'interview')).toBe(false);
    expect(open('sent', 'rejected')).toBe(true);
    expect(open('withdrawn')).toBe(true);
  });

  it('prend la pancarte de la candidature la plus avancée', () => {
    const [company] = groupCompanies([
      makeApp({ company: 'Talweg', status: phaseColumn('rejected') }),
      makeApp({ company: 'Talweg', status: phaseColumn('interview') }),
      makeApp({ company: 'Talweg', status: phaseColumn('sent') }),
    ], PIPELINE);
    expect(company.phase).toBe('interview');
    expect(company.applications.map((a) => PIPELINE.phaseOf(a.status))).toEqual(['interview', 'sent']);
    expect(company.rejected).toHaveLength(1);
  });

  it('garde à l’accueil les candidatures refusées et abandonnées', () => {
    const [mixed, left] = groupCompanies([
      makeApp({ company: 'Talweg', status: phaseColumn('withdrawn'), createdAt: '2026-10-01T10:00:00.000Z' }),
      makeApp({ company: 'Talweg', status: phaseColumn('rejected'), createdAt: '2026-10-02T10:00:00.000Z' }),
      makeApp({ company: 'Hélio', status: phaseColumn('withdrawn'), createdAt: '2026-10-03T10:00:00.000Z' }),
    ], PIPELINE);
    const counts = [mixed, left].map((c) => [c.phase, c.applications.length, c.rejected.length, c.abandoned.length]);
    expect(counts).toEqual([['rejected', 0, 1, 1], ['withdrawn', 0, 0, 1]]);
  });

  it('lit la phase des colonnes, pas leur nom', () => {
    const renamed = createPipeline(PIPELINE.columns.map((c) => (c.phase === 'offer' ? { ...c, label: 'Refusée' } : c)));
    const [company] = groupCompanies([makeApp({ status: phaseColumn('offer') })], renamed);
    expect(company.phase).toBe('offer');
  });

  it('ne laisse un squelette que là où plus personne ne répond', () => {
    const silent = (...phases: string[]) => groupCompanies(phases.map((phase) => makeApp({ company: 'Talweg', status: COMPLETE.columns.find((c) => c.phase === phase)!.id })), COMPLETE)[0].silent;
    expect(silent('ghosted', 'ghosted')).toBe(true);
    expect(silent('ghosted', 'withdrawn')).toBe(true);
    // Un ancien refus ne change rien : la pancarte annonce « Sans réponse ». Une candidature en cours, elle, peut encore en recevoir une.
    expect(silent('ghosted', 'rejected')).toBe(true);
    expect(silent('rejected')).toBe(false);
    expect(silent('ghosted', 'sent')).toBe(false);
    expect(silent('withdrawn')).toBe(false);
  });

  it('voit aussi le silence sans colonne « Sans réponse »', () => {
    const [old, recent] = [makeApp({ company: 'Talweg', status: phaseColumn('sent') }), makeApp({ company: 'Talweg', status: phaseColumn('sent') })];
    expect(groupCompanies([old], PIPELINE, new Set([old.id]))[0].silent).toBe(true);
    expect(groupCompanies([old, recent], PIPELINE, new Set([old.id]))[0].silent).toBe(false);
    expect(groupCompanies([old], PIPELINE)[0].silent).toBe(false);
  });

  it('suit un pipeline personnalisé : colonnes renommées, ajoutées, archivées ou retirées', () => {
    const interview = PIPELINE.columns.find((c) => c.phase === 'interview')!;
    const custom = createPipeline([
      ...PIPELINE.columns.filter((c) => c.phase !== 'ghosted'),
      { ...interview, id: 'visio', label: 'Refusé ?', position: 40 },
      { ...interview, id: 'jury', label: 'Jury', position: 41, archived: true },
    ]);
    const [company] = groupCompanies([
      makeApp({ company: 'Talweg', status: interview.id }), makeApp({ company: 'Talweg', status: 'visio' }), makeApp({ company: 'Talweg', status: 'jury' }),
    ], custom);
    expect(company.applications).toHaveLength(3);
    expect(company.phase).toBe('interview');
    // La colonne la plus à droite l'emporte entre deux entretiens.
    expect(custom.rank(company.status)).toBe(Math.max(...company.applications.map((a) => custom.rank(a.status))));
  });

  it('ne perd pas une candidature dont la colonne n’existe plus', () => {
    const [company] = groupCompanies([makeApp({ company: 'Talweg', status: 'colonne-supprimée' })], PIPELINE);
    expect(company.applications.length + company.rejected.length + company.abandoned.length).toBe(1);
  });
});

describe('plan de la ville', () => {
  const large = createLayout([40, 16]);
  const surfaces = new Surfaces(large);
  const terrain = createTerrain(large);
  const plans = [large.near, large.far];

  it('donne à chaque terrain une place différente, sans déplacer les anciens quand la ville grandit', () => {
    const small = createLayout([3, 1]);
    expect(small.near.lots.length).toBeGreaterThan(60);
    expect(large.lots.length).toBeGreaterThan(1200);
    const place = ({ index, x, z, yaw }: Lot) => ({ index, x, z, yaw });
    expect(large.near.lots.slice(0, small.near.lots.length).map(place)).toEqual(small.near.lots.map(place));
    expect(new Set(large.lots.map((l) => `${l.x}:${l.z}`)).size).toBe(large.lots.length);
  });

  it('garde les terrains hors des rues, façade sur un trottoir', () => {
    // La maison a son propre terrain, hors de la ville.
    for (const { x, z, yaw } of [...SERVICE_SITES.filter(({ id }) => id !== 'home'), ...large.lots]) {
      const door = doorstep(x, z, yaw, 2);
      expect([SIDEWALK, WALK], `${x} ; ${z}`).toContain(surfaces.at(door.x, door.z));
      if (x > large.town.west) expect(z).toBeLessThan(SHORE_LINE);
    }
    for (const { x, z, yaw } of large.lots) {
      for (const [across, inward] of [[-5.5, 0.5], [5.5, 0.5], [-5.5, 9], [5.5, 9]]) {
        const p = { x: x + across * Math.cos(yaw) - inward * Math.sin(yaw), z: z - across * Math.sin(yaw) - inward * Math.cos(yaw) };
        expect(surfaces.at(p.x, p.z), `${p.x} ; ${p.z}`).not.toBe(STREET);
      }
    }
  });

  it('ne fait se toucher aucun bâtiment, même au creux d’un virage', () => {
    const { lots } = large;
    const corners = ({ x, z, yaw }: Lot) => [-5.5, 0, 5.5].flatMap((a) => [0, 4.5, 9].map((b) => ({ x: x + a * Math.cos(yaw) - b * Math.sin(yaw), z: z - a * Math.sin(yaw) - b * Math.cos(yaw) })));
    const inside = (lot: Lot, p: { x: number; z: number }) => {
      const [dx, dz] = [p.x - lot.x, p.z - lot.z];
      const [across, inward] = [dx * Math.cos(lot.yaw) - dz * Math.sin(lot.yaw), -dx * Math.sin(lot.yaw) - dz * Math.cos(lot.yaw)];
      return Math.abs(across) < 5.5 && inward > 0 && inward < 9;
    };
    const clashes = lots.flatMap((lot) => lots.filter((other) => other !== lot && Math.hypot(other.x - lot.x, other.z - lot.z) < 20 && corners(other).some((p) => inside(lot, p))));
    expect(clashes).toEqual([]);
  });

  it('coupe les rues à chaque carrefour, et seulement là', () => {
    for (const { streets, nodes } of plans) {
      // Un bout de rue sans rien d'autre qu'une seule voisine serait un changement de nom au milieu de nulle part.
      const corner = (id: number) => {
        const [a, b] = nodes[id].streets.map((street) => {
          const line = streets[street];
          const { ux, uz } = line.at(line.ends[0] === id ? 0.5 : line.length - 0.5);
          return line.ends[0] === id ? [ux, uz] : [-ux, -uz];
        });
        return Math.abs(a[0] * b[0] + a[1] * b[1]) < 0.6;
      };
      nodes.forEach(({ streets: here, x, z }, id) => expect(here.length > 2 || (here.length === 2 && corner(id)), `${x} ; ${z}`).toBe(true));
      // Et aucune rue n'en traverse une autre sans carrefour.
      for (const street of streets) {
        for (let at = 14; at < street.length - 14; at += 6) {
          const p = street.at(at);
          expect(streets.filter((other) => other !== street && Math.hypot(other.middle.x - p.x, other.middle.z - p.z) < 130 && other.away(p) < 5)).toEqual([]);
        }
      }
    }
  });

  it('mêle de longues avenues et des rues qui serpentent, toutes reliées', () => {
    for (const plan of plans) {
      const seen = new Set([0]);
      for (const node of seen) for (const id of plan.nodes[node].streets) plan.streets[id].ends.forEach((end) => seen.add(end));
      expect(seen.size).toBe(plan.nodes.length);
    }
    const bend = (street: (typeof large.near.streets)[number]) => {
      const [a, b] = [street.path[0], street.path[street.path.length - 1]];
      return street.length / Math.hypot(b.x - a.x, b.z - a.z);
    };
    const { streets } = large.near;
    expect(Math.max(...streets.filter((s) => s.avenue).map(bend))).toBeLessThan(1.03);
    expect(streets.filter((s) => !s.avenue && bend(s) > 1.06).length).toBeGreaterThan(10);
  });

  it('reste plate, sauf quelques buttes que les rues gravissent en douceur', () => {
    const steep = plans.flatMap((plan) => plan.streets.flatMap((street) => Array.from({ length: Math.floor(street.length / 4) }, (_, i) => {
      const [a, b] = [street.at(i * 4), street.at(i * 4 + 4)];
      return Math.abs(terrain.relief(b.x, b.z) - terrain.relief(a.x, a.z)) / 4;
    })));
    expect(Math.max(...steep)).toBeLessThan(0.24);
    expect(Math.max(...steep)).toBeGreaterThan(0.08);
    // Une centaine de points sur les avenues : tous à la même hauteur.
    for (const { x, z } of large.near.streets.filter((s) => s.avenue).map((s) => s.middle)) expect(terrain.relief(x, z)).toBe(0);
    const { blocks } = large.near;
    expect(blocks.filter((b) => b.hill > 0).length).toBeGreaterThan(2);
    expect(blocks.filter((b) => b.hill > 0).length).toBeLessThan(blocks.length / 3);
    // Les montagnes sont au nord, hors de la ville.
    const heights = Array.from({ length: 60 }, (_, i) => terrain.height(large.town.west + i * 12, large.town.north - 60));
    expect(Math.max(...heights)).toBeGreaterThan(15);
  });

  const people = (place: string, ...keys: string[]): Resident[] => keys.map((key) => ({ key, far: false, place, city: place.split(' ')[0] }));
  const streetsOf = ({ lots, size }: City) => {
    const layout = createLayout(size);
    const streets = new Map(layout.lots.map((lot) => [lot.index, lot.index >= FAR_LOTS ? layout.far.streets[lot.street] : layout.near.streets[lot.street]]));
    return (key: string) => streets.get(lots[key])!;
  };

  it('rassemble les entreprises d’un même lieu dans la même rue, et les quartiers d’une ville côte à côte', () => {
    const street = streetsOf(settleCity([...people('paris 15', 'a', 'b', 'c'), ...people('lyon', 'd'), ...people('paris 8', 'e'), ...people('nantes', 'f')]));
    expect(new Set(['a', 'b', 'c'].map(street)).size).toBe(1);
    expect(new Set(['a', 'd', 'e', 'f'].map(street)).size).toBe(4);
    const [a, e] = [street('a').middle, street('e').middle];
    expect(Math.hypot(a.x - e.x, a.z - e.z)).toBeLessThan(110);
  });

  it('ne donne jamais deux noms à une rue, même quand la ville grandit', () => {
    const crowd = (count: number) => Array.from({ length: count }, (_, i): Resident => ({ key: `c${i}`, far: i % 5 === 0, place: `p${(i * 7) % 31}`, city: `v${i % 6}` }));
    let city = settleCity(crowd(40));
    for (const count of [90, 220, 600]) {
      const before = city;
      city = settleCity(crowd(count), before);
      const street = streetsOf(city);
      const names = new Map<unknown, Set<string>>();
      for (const { key, place } of crowd(count)) names.set(street(key), (names.get(street(key)) ?? new Set()).add(place));
      expect([...names.values()].filter((places) => places.size > 1)).toEqual([]);
      // Personne ne déménage parce que d'autres arrivent.
      expect(city.lots).toMatchObject(before.lots);
    }
  });

  it('prolonge une rue trop petite, sans déloger personne', () => {
    const first = settleCity(people('paris', 'a', 'b'));
    const crowd = Array.from({ length: 60 }, (_, i) => `n${i}`);
    const city = settleCity([...people('paris', 'a', 'b', ...crowd), ...people('lille', 'z')], first);
    expect(city.lots).toMatchObject(first.lots);
    expect(new Set(Object.values(city.lots)).size).toBe(63);
    const street = streetsOf(city);
    expect([...crowd, 'a'].map(street)).not.toContain(street('z'));
  });

  it('garde l’adresse d’une entreprise, sauf si elle change de ville', () => {
    const city = settleCity([...people('paris', 'a'), ...people('lille', 'b')]);
    expect(settleCity([...people('paris', 'a'), ...people('lille', 'b')], city)).toEqual(city);
    // Seule dans sa rue, elle la rebaptise sans bouger.
    expect(settleCity(people('lille', 'a', 'b'), city)).toEqual(city);
    // Le déménagement d'un seul ne débaptise pas la rue des autres.
    const street = settleCity(people('paris', 'a', 'b', 'c'));
    const after = settleCity([...people('lille', 'a'), ...people('paris', 'b', 'c')], street);
    expect(after.lots).toMatchObject({ b: street.lots.b, c: street.lots.c });
    expect(streetsOf(after)('a')).not.toBe(streetsOf(after)('b'));
  });

  it('sépare deux entreprises enregistrées au même endroit', () => {
    const { lots } = settleCity(people('paris', 'a', 'b'), { lots: { a: 3, b: 3 } });
    expect(lots.a).toBe(3);
    expect(lots.b).not.toBe(3);
  });

  it('installe de l’autre côté du pont une entreprise dont tout est fini, et la ramène ensuite', () => {
    const [a, b] = people('paris', 'a', 'b');
    const before = settleCity([a, b]);
    const over = settleCity([{ ...a, far: true }, b], before);
    expect(over.lots.a).toBeGreaterThanOrEqual(FAR_LOTS);
    expect(over.lots.b).toBe(before.lots.b);
    expect(settleCity([a, b], over).lots.a).toBeLessThan(FAR_LOTS);
  });

  it('range vingt mille entreprises en un clin d’œil, chacune chez elle', () => {
    const many = Array.from({ length: 20_000 }, (_, i): Resident => ({ key: `c${i}`, far: i % 3 === 0, place: `p${i % 60}`, city: `v${i % 9}` }));
    const city = settleCity(many);
    expect(new Set(Object.values(city.lots)).size).toBe(20_000);
    expect(settleCity(many, city)).toEqual(city);
  }, 30_000);

  it('relie les deux îles par une route continue', () => {
    const layout = createLayout([12, 5]);
    const surfaces = new Surfaces(layout);
    const { bridge } = layout;
    for (let x = layout.far.gate.x - 5; x < layout.near.gate.x + 5; x += 0.5) {
      expect(Math.abs(x - bridge.x) < bridge.w / 2 || surfaces.at(x, bridge.z) === STREET, `x = ${x}`).toBe(true);
    }
  });

  it('mesure la distance à une ruelle, bouts compris', () => {
    const [a, b] = [{ x: 0, z: 0 }, { x: 0, z: -40 }];
    expect(toSegment({ x: KERB, z: -20 }, a, b)).toEqual({ distance: KERB, t: 0.5 });
    expect(toSegment({ x: 0, z: 3 }, a, b).distance).toBe(3);
  });
});

describe('objectifs', () => {
  const quests = (input: Partial<QuestInput>) =>
    computeQuests({ applications: [], reminders: [], pipeline: PIPELINE, settings: { weeklyGoal: 5 }, today: TODAY, ducklings: DUCKLINGS, ...input });
  const reminder = (application: Reminder['application'], overdueDays: number): Reminder =>
    ({ application, kind: 'follow_up', dueDate: TODAY, overdueDays, reason: '' }) as Reminder;

  it('envoie au centre d’emploi quand le suivi est vide', () => {
    expect(quests({})[0]).toEqual({ id: 'first', target: { service: 'center' } });
  });

  it('met les relances en premier, sans celles à venir', () => {
    const late = makeApp({ company: 'Hélio', status: phaseColumn('sent') });
    const later = makeApp({ company: 'Talweg', status: phaseColumn('sent') });
    expect(quests({ applications: [late, later], reminders: [reminder(late, 3), reminder(later, -2)] })[0])
      .toEqual({ id: 'follow-up', count: 1, company: 'Hélio', target: { service: 'post' } });
  });

  it('propose de postuler d’abord là où la date limite est la plus proche', () => {
    const applications = [
      makeApp({ company: 'Sans date', status: ready, interest: 5 }),
      makeApp({ company: 'Bientôt', status: ready, deadline: '2026-11-15' }),
      makeApp({ company: 'Plus tard', status: ready, deadline: '2026-12-15' }),
    ];
    expect(quests({ applications }).find((q) => q.id === 'apply')).toMatchObject({ count: 3, company: 'Bientôt', target: { company: 'bientot' } });
  });

  it('classe ce qui est prêt : date limite à venir, sans date, puis date passée', () => {
    const list = readyToSend([
      makeApp({ company: 'Passée', status: ready, deadline: '2026-11-01' }),
      makeApp({ company: 'Sans date', status: ready }),
      makeApp({ company: 'Bientôt', status: ready, deadline: '2026-11-15' }),
      makeApp({ company: 'Déjà envoyée', status: phaseColumn('sent') }),
    ], PIPELINE, TODAY);
    expect(list.map((a) => a.company)).toEqual(['Bientôt', 'Sans date', 'Passée']);
  });

  it('ne propose rien à envoyer quand une seule colonne sert au tri et à l’envoi', () => {
    const single = createPipeline(PIPELINE.columns.filter((c) => c.phase !== 'prospect' || c.id === PIPELINE.inbox.id));
    expect(readyToSend([makeApp({ status: single.inbox.id })], single, TODAY)).toEqual([]);
  });

  it('compte les offres à trier à part des candidatures à envoyer', () => {
    const list = quests({ applications: [makeApp({ status: PIPELINE.inbox.id }), makeApp({ status: PIPELINE.inbox.id })] });
    expect(list.find((q) => q.id === 'triage')).toMatchObject({ count: 2 });
    expect(list.some((q) => q.id === 'apply')).toBe(false);
  });

  it('retire l’objectif de la semaine une fois atteint, ou sans objectif', () => {
    const applications = [makeApp({ status: phaseColumn('sent'), appliedAt: TODAY })];
    expect(quests({ applications }).find((q) => q.id === 'week')).toMatchObject({ count: 1, goal: 5 });
    expect(quests({ applications, settings: { weeklyGoal: 1 } }).some((q) => q.id === 'week')).toBe(false);
    expect(quests({ applications, settings: { weeklyGoal: 0 } }).some((q) => q.id === 'week')).toBe(false);
  });

  it('cherche les canetons jusqu’au dernier', () => {
    expect(quests({ ducklings: 4 }).at(-1)).toMatchObject({ id: 'ducklings', count: 4 });
    expect(quests({ ducklings: 5 }).some((q) => q.id === 'ducklings')).toBe(false);
  });
});

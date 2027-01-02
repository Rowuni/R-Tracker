import { useCallback, useMemo } from 'react';
import { todayISO } from '@shared/dates';
import { computeInsights } from '@shared/insights';
import type { Pipeline } from '@shared/pipeline';
import { levelOf, type Progress } from '@shared/progress';
import { findUnanswered } from '@shared/rules';
import type { Application } from '@shared/schema';
import type { TrialKind } from '@shared/trials';
import { useReminders } from '@/hooks/use-reminders';
import { t } from '@/lib/i18n';
import { useApplications, useEvents, useGameProgress, usePipeline, useSearches, useSettings } from '@/lib/queries';
import { sortTriage } from '@/lib/triage';
import { groupCompanies, hasClosedFile, isOver, type Company } from '../../companies';
import type { CityPlan } from '../../play/types';
import { SERIES_XP } from '../../questions';
import { computeQuests, readyToSend, type Quest } from '../../quests';
import { loadSave, type Save } from '../../save';
import { settleCity } from '../../world/addresses';
import { labAddresses } from '../../world/lab';
import { FIRST } from '../../world/layout';
import type { RoomData } from '../../world/room';
import { TONE_COLORS } from '../../world/tones';

const EMPTY: readonly Application[] = [];

/** Le suivi, vu depuis la ville. */
export interface CityData {
  /** Candidatures, historique et recherche sont arrivés : la ville peut se bâtir. */
  ready: boolean;
  /** L'historique est là : un objectif qui disparaît est vraiment accompli. */
  settled: boolean;
  search: string | null;
  applications: readonly Application[];
  pipeline: Pipeline;
  companies: readonly Company[];
  plan: CityPlan;
  quests: readonly Quest[];
  progress: Progress | null;
  rooms: RoomData;
  /** Relances à envoyer. */
  due: number;
  /** Offres à trier. */
  waiting: number;
  /** Les mêmes, les mieux notées d'abord : le vent en cache quelques-unes en ville. */
  offers: readonly string[];
  titleOf: (id: string) => string;
  labelOf: (status: string) => string;
  companyOf: (key: string) => Company | undefined;
}

/** Les adresses de chacun, et si le pont est ouvert. */
function planOf(companies: readonly Company[], search: CityData['search'], onIsland: boolean): CityPlan {
  if (onIsland) return { lots: labAddresses(companies), size: FIRST, open: true, lab: true };
  const { lots, sizes, opened } = loadSave();
  const city = settleCity(companies.map((c) => ({ key: c.key, far: isOver(c), place: c.place.key, city: c.place.city })), search === null ? {} : { lots: lots[search], size: sizes[search] });
  // Le pont, une fois ouvert, le reste : un dossier remis en cours ne referme pas l'île.
  return { ...city, open: hasClosedFile(companies) || (search !== null && opened.includes(search)) };
}

/** Les séries du café rapportent des XP de jeu, en plus de ceux du suivi. */
function useProgress(trained: number): Progress | null {
  const tracked = useGameProgress();
  return useMemo(() => {
    if (!tracked || trained === 0) return tracked;
    const xp = tracked.xp + trained * SERIES_XP;
    return { ...tracked, xp, ...levelOf(xp) };
  }, [tracked, trained]);
}

export function useCityData(save: Pick<Save, 'trained' | 'ducklings'>, trial: TrialKind | null): CityData {
  const { data: loaded } = useApplications();
  const { data: events } = useEvents();
  const applications = loaded ?? EMPTY;
  const pipeline = usePipeline();
  const settings = useSettings();
  const reminders = useReminders();
  const progress = useProgress(save.trained);
  const search = useSearches().data?.active ?? null;

  // La même règle que « Sans réponse » du tableau de bord : elle ne dépend pas des colonnes de chacun.
  const unanswered = useMemo(
    () => new Set(events ? findUnanswered(applications, events, todayISO(), settings.noAnswerWeeks * 7, pipeline).map((u) => u.application.id) : []),
    [applications, events, settings.noAnswerWeeks, pipeline],
  );
  const onIsland = trial === 'island';
  // En réserve : ces bâtiments sortiront un par un, une fois soignés.
  const branded = onIsland || trial === 'brands';
  const companies = useMemo(() => groupCompanies(applications, pipeline, unanswered, branded), [applications, pipeline, unanswered, branded]);
  const plan = useMemo(() => planOf(companies, search, onIsland), [companies, search, onIsland]);
  const quests = useMemo(
    () => computeQuests({ applications, reminders: reminders.list, pipeline, settings, today: todayISO(), ducklings: save.ducklings.length }),
    [applications, reminders.list, pipeline, settings, save.ducklings.length],
  );
  const offers = useMemo(() => sortTriage(applications.filter((a) => a.status === pipeline.inbox.id), 'interest', []).map((a) => a.id), [applications, pipeline]);
  const byId = useMemo(() => new Map(applications.map((a) => [a.id, a])), [applications]);
  const byKey = useMemo(() => new Map(companies.map((c) => [c.key, c])), [companies]);
  const rooms = useMemo<RoomData>(() => {
    const counts = new Map<string, number>();
    for (const { status } of applications) counts.set(status, (counts.get(status) ?? 0) + 1);
    const inColumn = (id: string) => counts.get(id) ?? 0;
    return {
      columns: pipeline.columns.map((c) => ({ color: TONE_COLORS[c.tone], cards: inColumn(c.id) })),
      triage: inColumn(pipeline.inbox.id),
      ready: readyToSend(applications, pipeline, todayISO()).length,
      reminders: reminders.dueCount,
      funnel: computeInsights(applications, events ?? [], pipeline).funnel.map((step) => step.count),
      trophies: progress?.achievements.map(({ id, count, goal }) => ({ id, ratio: count / goal })) ?? [],
      colorOf: (id) => TONE_COLORS[pipeline.get(byId.get(id)?.status ?? '').tone],
    };
  }, [applications, events, pipeline, byId, reminders.dueCount, progress]);

  return {
    ready: loaded !== undefined && search !== null, settled: events !== undefined, search, applications, pipeline, companies, plan, quests, progress, rooms, due: reminders.dueCount, waiting: rooms.triage, offers,
    titleOf: useCallback((id) => byId.get(id)?.position || t('Poste non précisé'), [byId]),
    labelOf: useCallback((status) => pipeline.get(status).label, [pipeline]),
    companyOf: useCallback((key) => byKey.get(key), [byKey]),
  };
}

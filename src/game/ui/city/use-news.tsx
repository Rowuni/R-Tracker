import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Phase } from '@shared/pipeline';
import { newlyUnlocked, type Progress } from '@shared/progress';
import { ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { t } from '@/lib/i18n';
import { isOver, type Company } from '../../companies';
import type { Engine } from '../../engine';
import type { HatId } from '../../models/characters';
import type { Quest, Target } from '../../quests';
import { HAT_RULES, hatUnlocked, loadSave, updateSave } from '../../save';
import { FAR_LOTS } from '../../world/layout';
import { PixelIcon } from '../pixels';
import { HAT_NAMES, questTitle } from '../texts';
import type { CityData } from './use-city-data';

/** Recherche affichée et ses candidatures, pour ne fêter que ce qui vient de changer. */
interface Seen {
  search: CityData['search'];
  /** Colonne de chaque candidature, et étape qu'elle représentait alors. */
  steps: ReadonlyMap<string, { status: string; phase: Phase }>;
  /** Entreprises de l'île d'en face, et de la ville. */
  far: ReadonlyMap<string, boolean>;
  open: boolean;
}

const seenIn = ({ search, applications, pipeline, companies, plan }: CityData): Seen => ({
  search, open: plan.open,
  steps: new Map(applications.map((a) => [a.id, { status: a.status, phase: pipeline.phaseOf(a.status) }])),
  far: new Map(companies.map((c) => [c.key, plan.lots[c.key] >= FAR_LOTS])),
});

/** Retient les terrains et le pont : la ville garde sa forme d'une fois sur l'autre. */
function rememberPlan(search: string, { lots, size, open }: CityData['plan']): void {
  const saved = loadSave();
  if (open && !saved.opened.includes(search)) updateSave({ opened: [...saved.opened, search] });
  updateSave({ lots: { ...saved.lots, [search]: lots }, sizes: { ...saved.sizes, [search]: [...size] } });
}

function announceBridge(moved: Company | undefined, guide: (target: Target) => void): void {
  toast(t('Le pont vers l’autre île est ouvert'), {
    id: 'bridge', duration: 9000, icon: <PixelIcon id="bridge" />, description: moved ? t('{0} s’y installe, et ses dossiers y restent consultables.', moved.name) : t('Les entreprises sans candidature en cours s’y installeront.'),
    action: { label: t('Me guider'), onClick: () => guide({ spot: 'far' }) },
  });
}

function announceMove(moved: Company): void {
  const over = isOver(moved);
  toast(over ? t('{0} s’installe sur l’autre île', moved.name) : t('{0} revient en ville', moved.name), {
    id: `moved-${moved.key}`, icon: <PixelIcon id="bridge" />, description: over ? t('Plus aucune candidature en cours, mais ses dossiers y restent consultables.') : t('Une candidature y est de nouveau en cours.'),
  });
}

/** La ville suit le suivi : bâtiments, puis fêtes pour ce qui a avancé. */
export function useTracking(engine: Engine | null, data: CityData, guide: (target: Target) => void): void {
  const { search, applications, pipeline, companies, plan, rooms } = data;
  const seen = useRef<Seen | null>(null);
  const guideTo = useEffectEvent(guide);
  const read = useEffectEvent(() => seenIn(data));
  useEffect(() => {
    if (!engine || search === null) return;
    const before = seen.current;
    const now = read();
    const same = before?.search === search;
    engine.setCompanies(companies, plan, same);
    engine.refreshRoom(rooms);
    seen.current = now;
    rememberPlan(search, plan);
    if (!same) return;
    const moved = companies.find((c) => before.far.has(c.key) && before.far.get(c.key) !== now.far.get(c.key));
    if (plan.open && !before.open) announceBridge(moved, (target) => guideTo(target));
    else if (moved) announceMove(moved);
    // La candidature a changé de colonne : modifier l'étape d'une colonne, ou la supprimer, ne se fête pas.
    const reached = (phase: Phase) => applications.find(({ id, status }) => {
      const old = before.steps.get(id);
      return old !== undefined && old.status !== status && old.phase !== phase && pipeline.phaseOf(status) === phase;
    });
    const accepted = reached('accepted');
    if (accepted) {
      engine.celebrate('accepted');
      toast.success(t('{0} vous attend. Félicitations !', accepted.company), { duration: 9000, icon: <PixelIcon id="hall" /> });
    } else if (reached('sent') || reached('interview') || reached('offer')) engine.celebrate('applied');
  }, [engine, search, companies, plan, applications, pipeline, rooms]);
}

/** Les offres à trier se cachent en ville. `greet` : on peut le dire, à qui n'en a encore jamais trouvé. */
export function useOffers(engine: Engine | null, offers: readonly string[], greet: boolean): void {
  useEffect(() => engine?.setOffers(offers), [engine, offers]);
  const told = useRef(false);
  const some = offers.length > 0;
  useEffect(() => {
    if (!engine || !some || !greet || told.current || loadSave().tally.offers > 0) return;
    told.current = true;
    toast(t('Des offres se cachent en ville'), { id: 'offers', duration: 9000, icon: <PixelIcon id="triage" />, description: t('Affiches, papiers roulés, bouteilles sur la plage… Flairez pour trouver la plus proche.') });
  }, [engine, some, greet]);
}

/** Tenue que ce niveau vient d'ouvrir. */
function hatAt(level: number, before: number): HatId | undefined {
  const state = { grapes: 0, ducklings: 0, gift: false, owned: [] };
  return (Object.keys(HAT_RULES) as HatId[]).find((id) => 'level' in HAT_RULES[id] && hatUnlocked(id, { ...state, level }) && !hatUnlocked(id, { ...state, level: before }));
}

/** Succès et niveaux gagnés pendant que l'on joue. */
export function useRewards(engine: Engine | null, progress: Progress | null): void {
  const known = useRef<Progress | null>(null);
  useEffect(() => {
    const before = known.current;
    known.current = progress;
    if (!before || !progress || !engine) return;
    const [first, ...others] = newlyUnlocked(before, progress);
    if (first) toast.success(others.length > 0 ? t('{0} succès obtenus', others.length + 1) : t('Succès obtenu ! {0}', ACHIEVEMENT_LABELS[first]), { icon: <PixelIcon id="hall" /> });
    if (progress.level <= before.level) return;
    engine.celebrate('small');
    const hat = hatAt(progress.level, before.level);
    toast.success(t('Niveau {0} !', progress.level), { icon: <PixelIcon id="hall" />, description: hat && t('Nouveau dans votre garde-robe, {0}', HAT_NAMES[hat]) });
  }, [progress, engine]);
}

/** Un objectif suivi qui disparaît est accompli : on le dit, et `onDone` cesse de le suivre. `watching` : faux tant que tout n'est pas chargé. */
export function useQuestDone(followed: Quest | undefined, { tracking, watching, onDone }: { tracking: boolean; watching: boolean; onDone: () => void }): void {
  const title = followed ? questTitle(followed) : null;
  const [doing, setDoing] = useState(title);
  const [done, setDone] = useState<{ title: string } | null>(null);
  if (watching && title !== doing) {
    setDoing(title);
    if (title === null && doing !== null && tracking) {
      setDone({ title: doing });
      onDone();
    }
  }
  useEffect(() => {
    if (done) toast.success(t('Objectif accompli ! {0}', done.title));
  }, [done]);
}

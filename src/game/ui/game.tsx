import { useQueryClient } from '@tanstack/react-query';
import { Box, Bug, Eye, House, LogOut, Play } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import { findUnanswered } from '@shared/rules';
import type { Phase } from '@shared/pipeline';
import { computeInsights } from '@shared/insights';
import { levelOf, newlyUnlocked, type Progress } from '@shared/progress';
import type { Application } from '@shared/schema';
import { TRIAL_KINDS, type Trial, type TrialKind } from '@shared/trials';
import { normalizeText } from '@shared/text';
import { Switch } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { isTypingTarget, useWindowKeydown } from '@/hooks/use-hotkeys';
import { ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { api, errorMessage, setTrialBase } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatNumber, pluralize } from '@/lib/format';
import { setPlaying } from '@/lib/game-mode';
import { t } from '@/lib/i18n';
import { useApplications, useEvents, useGameProgress, usePipeline, useSearches, useSettings } from '@/lib/queries';
import { groupCompanies, hasClosedFile, isOver, type Company } from '../companies';
import { COMMANDS, COMMAND_INFO, TRIAL_INFO, findSong, findTrial, nameOf, parseCommand, trialName } from '../console';
import type { Command } from '../core/input';
import type { ScreenRect } from '../core/shot';
import { Engine, type Limit, type View } from '../engine';
import { interceptLinks } from '../links';
import { SERIES_XP } from '../questions';
import { parseSong } from '../core/song';
import type { HatId } from '../models/characters';
import { computeQuests, readyToSend, type QuestId, type Target } from '../quests';
import { ALL_HATS, HAT_RULES, TIME_MODES, WARES, buy, endTrial, hatUnlocked, loadSave, purse, restartSave, startTrial, updateSave, type Save, type TimeMode, type Ware } from '../save';
import { settleCity } from '../world/addresses';
import { labAddresses } from '../world/lab';
import { FAR_LOTS, FIRST, SERVICE_SITES } from '../world/layout';
import type { RoomData } from '../world/room';
import { TONE_COLORS } from '../world/tones';
import type { Action, NpcId, PanelId, Place } from '../world/zone';
import '../game.css';
import { BrowserPanel, hasBrowser } from './browser-panel';
import { Console, Meter, type Line } from './console';
import { Controls } from './controls';
import { EmbeddedApp } from './embedded-app';
import { Clock, CornerButtons, Dashboard, DialogueBox, FlightCard, PlaceBanner, Prompt, QuestList, Rockets, Status } from './hud';
import { signOf, useDevice, takePad, watchKeyboard } from './device';
import { readKeyboard } from './keys';
import { Minimap, TownMap } from './map';
import { pressPad } from './pad';
import { pickText } from './pick-file';
import { BusPanel, CompanyPanel, PostPanel, ReadyPanel, Shop, Trophies, Wardrobe, dossierOf } from './panels';
import { PixelIcon, PixelText } from './pixels';
import { ReportPanel } from './report';
import { Training } from './training';
import { STEPS, Tutorial } from './tutorial';
import {
  HAT_NAMES, FAR_NAME, PANEL_NAMES, TIME_LABELS, TOWN, dialogueFor, placeIcon, placeName, promptFor, questTitle, receptionDialogue, targetName, wareText, type Choice, type Dialogue, type Folder,
} from './texts';
import type { StopId } from '../world/buses';
import { GamePage, PageExit, Panel } from './window';

/** Pages et panneaux empilés : ouvrir une annonce depuis un dossier y ramène ensuite. */
type Layer =
  | { kind: 'app'; path: string; title: string; panel?: PanelId }
  | { kind: 'browser'; url?: string; applicationId?: string }
  /** `desk` : le bureau où le dossier s'est ouvert ; en choisir un autre n'en change pas. */
  | { kind: 'company'; company: string; id?: string; desk?: string; folder?: Folder }
  | { kind: 'talk'; npc: NpcId; spot: string }
  | { kind: 'reception'; company: string; spot: string }
  | { kind: 'bus'; stop: StopId }
  | { kind: 'post' | 'ready' | 'wardrobe' | 'trophies' | 'training' | 'map' | 'menu' | 'intro' | 'outro' | 'shop' | 'report' };

const PAGE_KINDS: ReadonlySet<Layer['kind']> = new Set(['app', 'browser', 'company', 'post', 'ready', 'training', 'map']);

/** Où regarder : la page du dessus reste sur la surface où la première s'est ouverte. */
function viewOf(layers: readonly Layer[]): View | null {
  const top = layers.at(-1);
  if (!top) return null;
  if (top.kind === 'talk' || top.kind === 'reception') return { kind: 'talk', spot: top.spot };
  if (top.kind === 'wardrobe' || top.kind === 'shop') return { kind: 'self' };
  if (top.kind === 'trophies') return { kind: 'shelf' };
  if (!PAGE_KINDS.has(top.kind)) return null;
  for (const layer of [...layers].reverse()) {
    if (layer.kind === 'app' && layer.panel) return { kind: 'page', panel: layer.panel };
    if (layer.kind === 'company') return { kind: 'page', application: layer.desk };
    if (layer.kind === 'post' || layer.kind === 'ready' || layer.kind === 'training') return { kind: 'page', panel: layer.kind };
    if (layer.kind === 'browser' && layer.url === undefined) return { kind: 'page', panel: 'browser' };
  }
  return { kind: 'page' };
}

const PATHS: Partial<Record<PanelId, string>> = {
  pipeline: '/pipeline', list: '/candidatures', dashboard: '/', triage: '/tri', assistant: '/assistant', new: '/fiche?app=new',
  stats: '/statistiques', import: '/import', export: '/import?vue=export', backup: '/parametres#sauvegardes', settings: '/parametres', about: '/a-propos',
};
const PATH_TITLES: Readonly<Record<string, string>> = {
  '/pipeline': PANEL_NAMES.pipeline, '/candidatures': PANEL_NAMES.list, '/': PANEL_NAMES.dashboard, '/tri': PANEL_NAMES.triage, '/assistant': PANEL_NAMES.assistant,
  '/statistiques': PANEL_NAMES.stats, '/import': PANEL_NAMES.import, '/parametres': PANEL_NAMES.settings, '/a-propos': PANEL_NAMES.about, '/fiche': t('Fiche'),
};

const EMPTY: readonly Application[] = [];
const INTRO: Dialogue = {
  name: t('Bienvenue à {0}', TOWN),
  lines: [
    t('Vous êtes un renard curieux et malin, et vous finissez toujours par trouver. Cette ville, c’est votre recherche. Chaque entreprise que vous suivez y a son immeuble, dans la rue de sa ville, et la pancarte au-dessus montre où en est votre candidature.'),
    t('Je vous fais visiter ? Deux minutes, le temps de vous dégourdir les pattes.'),
  ],
  choices: [{ label: t('Commencer la visite'), do: null }, { label: t('Je me débrouille'), do: { skip: true } }],
};
const OUTRO: Dialogue = {
  name: t('La ville est à vous'),
  lines: [
    t('Le centre d’emploi sert à attraper des offres, la Poste à relancer, le café à s’entraîner, et votre maison à tout ranger. Touchez un objectif, en haut à gauche, et la traînée jaune vous y mène.'),
    t('Croquez des raisins, Châtaigne les échange au marché. Les voitures garées se conduisent. Au bout du pont, une île garde les dossiers classés, et n’ouvre qu’au premier refus ou abandon. Voici cinq grappes pour commencer !'),
  ],
  choices: [{ label: t('C’est parti !'), do: null }],
};

/** Recherche affichée et ses candidatures, pour ne fêter que ce qui vient de changer. */
interface Seen {
  search: string;
  /** Colonne de chaque candidature, et étape qu'elle représentait alors. */
  steps: ReadonlyMap<string, { status: string; phase: Phase }>;
  /** Entreprises de l'île d'en face, et de la ville. */
  far: ReadonlyMap<string, boolean>;
  open: boolean;
}

/** Le jeu, sur la vraie base ou sur une base d'essai choisie dans la console. */
export function Game() {
  const queries = useQueryClient();
  const [session, setSession] = useState<{ run: number; trial: Trial | null; busy: boolean }>({ run: 0, trial: null, busy: false });
  const open = useRef(false);

  const change = async (kind: TrialKind | null) => {
    // La ville se referme d'abord, et enregistre sa partie là où elle l'a prise.
    flushSync(() => setSession((s) => ({ ...s, busy: true })));
    await queries.cancelQueries();
    let { trial } = session;
    try {
      trial = kind ? await api.startTrial(kind) : null;
      if (!kind) await api.stopTrial();
    } catch (error) {
      toast.error(errorMessage(error));
    }
    open.current = trial !== null;
    setTrialBase(trial?.id ?? null);
    if (trial) startTrial();
    else endTrial();
    await queries.resetQueries();
    setSession(({ run }) => ({ run: run + 1, trial, busy: false }));
  };

  const leave = useEffectEvent(() => {
    if (!open.current) return;
    open.current = false;
    setTrialBase(null);
    endTrial();
    void api.stopTrial().catch(() => undefined);
    void queries.resetQueries();
  });
  useEffect(() => () => leave(), []);
  useEffect(() => {
    setPlaying(true);
    return () => setPlaying(false);
  }, []);

  if (session.busy) return <div className="game relative h-full overflow-hidden bg-[#1d2433]"><Loading done={0} /></div>;
  return <City key={session.run} trial={session.trial} onBase={(kind) => void change(kind)} onRestart={() => setSession((s) => ({ ...s, run: s.run + 1 }))} />;
}

interface CityProps {
  trial: Trial | null;
  /** Ouvre une base d'essai ; null : revient à la vraie. */
  onBase: (kind: TrialKind | null) => void;
  onRestart: () => void;
}

let lineId = 0;
const said = (text: ReactNode, typed = false): Line => ({ id: lineId++, text, typed });

function City({ trial, onBase, onRestart }: CityProps) {
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [built, setBuilt] = useState(0);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [lines, setLines] = useState<readonly Line[]>(() => [said(t('Console de {0}. Tapez « {1} » pour la liste des commandes.', TOWN, nameOf('help')))]);
  const [meter, setMeter] = useState<'off' | 'fps' | 'stats'>('off');
  const [stage, setStage] = useState<ScreenRect | null>(null);
  const [save, setSave] = useState<Save>(loadSave);
  const [layers, setLayers] = useState<readonly Layer[]>(() => (save.met ? [] : [{ kind: 'intro' }]));
  const [action, setAction] = useState<Action | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [riding, setRiding] = useState<'car' | 'bike' | null>(null);
  const [flying, setFlying] = useState(false);
  const [street, setStreet] = useState<string | null>(null);
  /** Étape de la visite ; null : pas de visite en cours. */
  const [tour, setTour] = useState<number | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  /** Lieu choisi sur le plan : il passe avant l'objectif suivi, jusqu'à l'arrivée. */
  const [destination, setDestination] = useState<Target | null>(null);

  const { data: loaded } = useApplications();
  const { data: events } = useEvents();
  const applications = loaded ?? EMPTY;
  const pipeline = usePipeline();
  const settings = useSettings();
  const reminders = useReminders();
  const tracked = useGameProgress();
  // Les séries du café rapportent des XP de jeu, en plus de ceux du suivi.
  const progress = useMemo<Progress | null>(() => {
    if (!tracked || save.trained === 0) return tracked;
    const xp = tracked.xp + save.trained * SERIES_XP;
    return { ...tracked, xp, ...levelOf(xp) };
  }, [tracked, save.trained]);
  const search = useSearches().data?.active ?? null;

  // La même règle que « Sans réponse » du tableau de bord : elle ne dépend pas des colonnes de chacun.
  const unanswered = useMemo(
    () => new Set(events ? findUnanswered(applications, events, todayISO(), settings.noAnswerWeeks * 7, pipeline).map((u) => u.application.id) : []),
    [applications, events, settings.noAnswerWeeks, pipeline],
  );
  const onIsland = trial?.kind === 'island';
  // En réserve : ces bâtiments sortiront un par un, une fois soignés.
  const branded = onIsland || trial?.kind === 'brands';
  const companies = useMemo(() => groupCompanies(applications, pipeline, unanswered, branded), [applications, pipeline, unanswered, branded]);
  const town = useMemo(() => {
    if (onIsland) return { lots: labAddresses(companies), size: FIRST, open: true, lab: true };
    const { lots: known, sizes, opened } = loadSave();
    const city = settleCity(companies.map((c) => ({ key: c.key, far: isOver(c), place: c.place.key, city: c.place.city })), search === null ? {} : { lots: known[search], size: sizes[search] });
    // Le pont, une fois ouvert, le reste : un dossier remis en cours ne referme pas l'île.
    return { ...city, open: hasClosedFile(companies) || (search !== null && opened.includes(String(search))) };
  }, [companies, search, onIsland]);
  const { lots } = town;
  const quests = useMemo(
    () => computeQuests({ applications, reminders: reminders.list, pipeline, settings, today: todayISO(), ducklings: save.ducklings.length }),
    [applications, reminders.list, pipeline, settings, save.ducklings.length],
  );
  const byId = useMemo(() => new Map(applications.map((a) => [a.id, a])), [applications]);
  const titleOf = useCallback((id: string) => byId.get(id)?.position || t('Poste non précisé'), [byId]);
  const roomData = useMemo<RoomData>(() => {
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

  const change = useCallback((patch: Partial<Save> | ((save: Save) => Partial<Save>)) => setSave((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })), []);
  useEffect(() => {
    // Terrains, pont et position s'enregistrent à part, sans redessiner l'interface.
    const { lots: _lots, sizes: _sizes, position: _position, opened: _opened, ...rest } = save;
    updateSave(rest);
  }, [save]);

  const push = useCallback((layer: Layer) => setLayers((list) => [...list, layer]), []);
  const pop = useCallback(() => setLayers((list) => list.slice(0, -1)), []);
  // Fenêtre refermée depuis la dernière fois : la visite attend ce geste.
  const last = layers.at(-1)?.kind ?? null;
  const [before, setBefore] = useState(last);
  if (last !== before) {
    setBefore(last);
    setClosed(last === null ? before : null);
  }
  const openPage = (path: string, panel?: PanelId) => push({ kind: 'app', path, panel, title: PATH_TITLES[path.split(/[?#]/)[0]] ?? '' });
  const openPanel = (panel: PanelId) => {
    const path = PATHS[panel];
    if (path !== undefined) openPage(path, panel);
    else if (panel === 'browser' || panel === 'post' || panel === 'ready' || panel === 'wardrobe' || panel === 'trophies' || panel === 'training' || panel === 'shop') push({ kind: panel });
  };
  const guide = (target: Target) => {
    setDestination(target);
    toast.info(t('Suivez la traînée jaune jusqu’à {0}', targetName(target, companies)), { id: 'guide' });
  };
  const track = (id: QuestId | null) => {
    setDestination(null);
    change({ tracked: id });
  };
  const travel = (target: Target) => {
    const spot = engine?.locate(target);
    if (spot) engine?.travel(spot);
    setLayers([]);
  };
  const switchView = () => change(({ view }) => ({ view: view === 'iso' ? 'follow' : 'iso' }));
  const remember = useCallback(() => {
    if (engine) updateSave({ position: engine.outside });
  }, [engine]);

  const sayClosed = () => toast(t('L’autre île est encore fermée'), { id: 'bridge', icon: <PixelIcon id="lock" />, description: t('Elle garde les dossiers classés, et ouvre à la première candidature refusée ou abandonnée. Rien ne presse !') });
  const onAction = useEffectEvent((next: Action, spot: string) => {
    switch (next.type) {
      case 'panel': openPanel(next.panel); break;
      case 'talk': push({ kind: 'talk', npc: next.npc, spot }); break;
      case 'reception': {
        push({ kind: 'reception', company: next.company, spot });
        const phase = companies.find((c) => c.key === next.company)?.phase;
        if (phase === 'offer' || phase === 'accepted') engine?.celebrate('applied');
        break;
      }
      case 'application': push({ kind: 'company', company: next.company, id: next.id, desk: next.id }); break;
      case 'plot':
        toast(t('Un coin de verdure, pour l’instant'), { id: `plot-${spot}`, icon: <PixelIcon id="key" />, description: t('Ajoutez une candidature puis une entreprise s’installera ici !') });
        break;
      case 'bridge': sayClosed(); break;
      case 'bus': push({ kind: 'bus', stop: next.stop }); break;
      case 'garage': toast(t('Le garage est vide'), { id: 'garage', icon: <PixelIcon id="car" />, description: t('Arrêtez-vous devant en voiture ou à vélo pour l’y ranger. Il y sera encore à votre retour.') }); break;
      case 'sleep': toast(t('Une bonne sieste, et tout va mieux.'), { id: 'sleep', icon: <PixelIcon id="home" /> }); break;
    }
  });
  const fire = () => {
    if (save.rockets === 0) toast(t('Plus de fusée. Châtaigne en vend au marché, sur l’allée de la mer.'), { id: 'rocket', icon: <PixelIcon id="rocket" /> });
    else if (engine?.fireworks(1)) change(({ rockets }) => ({ rockets: Math.max(0, rockets - 1) }));
    else toast(t('Dehors, plutôt. Une fusée, ça se tire sous le ciel.'), { id: 'rocket', icon: <PixelIcon id="rocket" /> });
  };
  const onCommand = useEffectEvent((command: Command) => {
    if (command === 'console') setConsoleOpen(true);
    else if (command === 'menu' || command === 'map') push({ kind: command });
    else if (command === 'view') switchView();
    else if (command === 'rocket') fire();
    else if (command === 'new') openPanel('new');
  });
  const onGrapes = useEffectEvent((index: number) => {
    const day = todayISO();
    change(({ grapes }) => ({ grapes: { day, found: grapes.day === day ? [...grapes.found, index] : [index], total: grapes.total + 1 } }));
  });
  const onDuckling = useEffectEvent((index: number) => {
    const found = [...new Set([...save.ducklings, index])];
    change({ ducklings: found });
    toast.success(found.length === 5 ? t('Les cinq canetons sont réunis !') : t('Un caneton vous suit, {0} sur 5', found.length), { icon: <PixelIcon id="duckling" /> });
  });
  const onFar = useEffectEvent((why: Limit) => {
    if (why === 'bridge') sayClosed();
    else if (why === 'wind') toast(t('Le vent souffle trop fort au large. Demi-tour !'), { id: 'far', icon: <PixelIcon id="propeller" /> });
    else toast(t('L’eau est trop froide par là-bas. Demi-tour !'), { id: 'far', icon: <PixelIcon id="port" /> });
  });

  const onOpened = useEffectEvent((company: string) => toast(t('{0} ouvre ses portes en ville', placeName({ company }, companies)), {
    id: `opened-${company}`, icon: <PixelIcon id="folder" />, action: { label: t('Me guider'), onClick: () => guide({ company }) },
  }));

  const guideTo = useEffectEvent((target: Target) => guide(target));

  const initial = useRef({ roomData, companies, town });
  useEffect(() => {
    if (!engine) initial.current = { roomData, companies, town };
  }, [engine, roomData, companies, town]);
  const ready = loaded !== undefined && search !== null;
  useEffect(() => {
    if (!ready || !container.current) return undefined;
    const host = container.current;
    let created: Engine | null = null;
    let cancelled = false;
    // Laisse l'écran-titre s'afficher avant de construire la ville, et sa police se charger.
    const start = async () => {
      await Promise.all([document.fonts.load("700 40px 'Bricolage Grotesque Variable'").catch(() => undefined), readKeyboard(), new Promise((done) => setTimeout(done, 60))]);
      if (cancelled) return;
      const city = new Engine(host, {
        save: loadSave(), day: todayISO(), data: initial.current.roomData,
        events: {
          onPrompt: setAction, onPlace: setPlace, onStage: setStage,
          onAction: (a, spot) => onAction(a, spot), onCommand: (c) => onCommand(c), onGrapes: (i) => onGrapes(i), onDuckling: (i) => onDuckling(i), onFar: (why) => onFar(why),
          onArrive: () => setDestination(null), onOpened: (company) => onOpened(company), onPad: pressPad, onPadUsed: takePad, onRide: setRiding, onGarage: (garage) => change({ garage }), onFly: setFlying, onStreet: setStreet,
        },
      });
      created = city;
      if (await city.load(initial.current.companies, initial.current.town, setBuilt)) setEngine(city);
    };
    void start();
    return () => {
      cancelled = true;
      // Une partie d'essai ne s'enregistre pas ; une ville inachevée n'a pas encore de position.
      if (created?.ready && !trial) updateSave({ position: created.outside });
      created?.dispose();
      setEngine(null);
    };
  }, [ready, trial, change]);

  useEffect(() => {
    if (!engine) return undefined;
    const timer = setInterval(() => updateSave({ position: engine.outside }), 4000);
    return () => clearInterval(timer);
  }, [engine]);

  // La ville suit le suivi : bâtiments, puis fêtes pour ce qui a avancé.
  const seen = useRef<Seen | null>(null);
  useEffect(() => {
    if (!engine || search === null) return;
    const before = seen.current;
    const same = before?.search === search;
    engine.setCompanies(companies, town, same);
    engine.refreshRoom(roomData);
    const steps = new Map(applications.map((a) => [a.id, { status: a.status, phase: pipeline.phaseOf(a.status) }]));
    const far = new Map(companies.map((c) => [c.key, lots[c.key] >= FAR_LOTS]));
    seen.current = { search, steps, far, open: town.open };
    const { opened } = loadSave();
    if (town.open && !opened.includes(String(search))) updateSave({ opened: [...opened, String(search)] });
    updateSave({ lots: { ...loadSave().lots, [search]: lots }, sizes: { ...loadSave().sizes, [search]: [...town.size] } });
    if (!same) return;
    const moved = companies.find((c) => before.far.has(c.key) && before.far.get(c.key) !== far.get(c.key));
    if (town.open && !before.open) {
      toast(t('Le pont vers l’autre île est ouvert'), {
        id: 'bridge', duration: 9000, icon: <PixelIcon id="bridge" />, description: moved ? t('{0} s’y installe, et ses dossiers y restent consultables.', moved.name) : t('Les entreprises sans candidature en cours s’y installeront.'),
        action: { label: t('Me guider'), onClick: () => guideTo({ spot: 'far' }) },
      });
    } else if (moved) {
      toast(isOver(moved) ? t('{0} s’installe sur l’autre île', moved.name) : t('{0} revient en ville', moved.name), {
        id: `moved-${moved.key}`, icon: <PixelIcon id="bridge" />, description: isOver(moved) ? t('Plus aucune candidature en cours, mais ses dossiers y restent consultables.') : t('Une candidature y est de nouveau en cours.'),
      });
    }
    // La candidature a changé de colonne : modifier l'étape d'une colonne, ou la supprimer, ne se fête pas.
    const reached = (phase: Phase) => applications.find((a) => {
      const old = before.steps.get(a.id);
      return old !== undefined && old.status !== a.status && old.phase !== phase && pipeline.phaseOf(a.status) === phase;
    });
    const accepted = reached('accepted');
    if (accepted) {
      engine.celebrate('accepted');
      toast.success(t('{0} vous attend. Félicitations !', accepted.company), { duration: 9000, icon: <PixelIcon id="hall" /> });
    } else if (reached('sent') || reached('interview') || reached('offer')) engine.celebrate('applied');
  }, [engine, search, companies, town, lots, applications, pipeline, roomData]);

  useEffect(() => engine?.configure(save), [engine, save]);
  useEffect(() => engine?.wear({ hat: save.hat, coat: save.coat, scarf: save.scarf }), [engine, save.hat, save.coat, save.scarf]);
  useEffect(() => engine?.setMode(save.view), [engine, save.view]);

  const followed = quests.find((q) => q.id === save.tracked);
  const goal = (tour === null ? null : STEPS[tour].guide) ?? destination ?? followed?.target ?? null;
  useEffect(() => engine?.guide(goal), [engine, goal]);

  // Un objectif suivi qui disparaît est accompli : on le dit, et la traînée s'efface.
  const title = followed ? questTitle(followed) : null;
  const [doing, setDoing] = useState(title);
  const [done, setDone] = useState<{ title: string } | null>(null);
  if (engine && events && title !== doing) {
    setDoing(title);
    if (title === null && doing !== null && save.tracked !== null) {
      setDone({ title: doing });
      setSave({ ...save, tracked: null });
    }
  }
  useEffect(() => {
    if (done) toast.success(t('Objectif accompli ! {0}', done.title));
  }, [done]);

  const known = useRef<Progress | null>(null);
  useEffect(() => {
    const before = known.current;
    known.current = progress;
    if (!before || !progress || !engine) return;
    const [first, ...others] = newlyUnlocked(before, progress);
    if (first) toast.success(others.length > 0 ? t('{0} succès obtenus', others.length + 1) : t('Succès obtenu ! {0}', ACHIEVEMENT_LABELS[first]), { icon: <PixelIcon id="hall" /> });
    if (progress.level <= before.level) return;
    engine.celebrate('small');
    const hat = (Object.keys(HAT_RULES) as HatId[]).find((id) => {
      const state = { grapes: 0, ducklings: 0, gift: false, owned: [] };
      return 'level' in HAT_RULES[id] && hatUnlocked(id, { ...state, level: progress.level }) && !hatUnlocked(id, { ...state, level: before.level });
    });
    toast.success(t('Niveau {0} !', progress.level), { icon: <PixelIcon id="hall" />, description: hat && t('Nouveau dans votre garde-robe, {0}', HAT_NAMES[hat]) });
  }, [progress, engine]);

  // Entreprise supprimée ou renommée : sa fenêtre se referme au lieu de rester vide.
  const showable = (layer: Layer): boolean => {
    if (layer.kind !== 'company' && layer.kind !== 'reception') return true;
    const company = companies.find((c) => c.key === layer.company);
    return company !== undefined && (layer.kind === 'reception' || dossierOf(company, layer.folder ?? 'current', layer.id) !== undefined);
  };
  if (loaded && !layers.every(showable)) setLayers(layers.filter(showable));

  const top = layers.at(-1);
  useEffect(() => {
    engine?.setPaused(layers.length > 0 || consoleOpen);
    engine?.show(viewOf(layers));
  }, [engine, layers, consoleOpen]);

  const firstQuest = () => quests.find((q) => q.target !== null)?.id ?? null;
  const closeIntro = (visit: boolean) => {
    setLayers((list) => list.filter((l) => l.kind !== 'intro'));
    if (visit) setTour(0);
    else change({ met: true, tracked: firstQuest() });
  };
  const quitTour = () => {
    setTour(null);
    change({ met: true, tracked: firstQuest() });
  };
  const stepTour = (next: number) => {
    if (next < STEPS.length) {
      setTour(next);
      return;
    }
    setTour(null);
    push({ kind: 'outro' });
  };
  const closeOutro = () => {
    setLayers((list) => list.filter((l) => l.kind !== 'outro'));
    // Les cinq grappes ne se gagnent qu'une fois, même si l'on refait la visite.
    if (!save.met) engine?.celebrate('small');
    change(({ met, grapes }) => ({ met: true, tracked: firstQuest(), ...(!met && { grapes: { ...grapes, total: grapes.total + 5 } }) }));
  };

  useWindowKeydown((e) => {
    if (!top || e.defaultPrevented) return;
    const closes = e.key === 'Escape' || (top.kind === 'map' && e.code === save.keys.map && !isTypingTarget(e.target));
    // La fiche et les confirmations de R-Tracker se ferment d'abord.
    if (!closes || document.querySelector('[role="dialog"], [role="menu"]')) return;
    e.preventDefault();
    if (top.kind === 'intro') closeIntro(false);
    else if (top.kind === 'outro') closeOutro();
    else pop();
  });

  const purchase = (ware: Ware) => {
    const patch = buy(save, ware);
    if (!patch) return;
    change(patch);
    engine?.audio.play('pick');
    if (ware.id === 'rocket') toast.success(t('Trois fusées en poche !'), { icon: <PixelIcon id="rocket" />, description: t('Sortez, et appuyez sur {0} pour en tirer une.', signOf('rocket', save.keys, device)) });
    else if (ware.id === 'hat-propeller') toast.success(t('{0}, c’est à vous !', wareText(ware.id).name), { duration: 9000, icon: <PixelIcon id="propeller" />, description: t('Dehors, appuyez deux fois sur {0} pour vous envoler.', signOf('jump', save.keys, device)) });
    else toast.success(t('{0}, c’est à vous !', wareText(ware.id).name), { icon: <PixelIcon id="shop" /> });
  };

  const run = (line: string) => {
    if (!engine) return;
    const say = (...answers: ReactNode[]) => setLines((list) => [...list, said(line, true), ...answers.map((answer) => said(answer))].slice(-300));
    const command = parseCommand(line);
    if (!command) {
      say(t('Commande inconnue. Tapez « {0} » pour la liste.', nameOf('help')));
      return;
    }
    const { id, argument, numbers: [first, second] } = command;
    const usage = () => say(t('Écrivez {0} {1}', nameOf(id), COMMAND_INFO[id].argument ?? ''));
    const onOff = (on: boolean) => say(on ? t('Activé.') : t('Désactivé.'));
    switch (id) {
      case 'help':
        say(...COMMANDS.map((c) => <span key={c} className="grid grid-cols-[16rem_1fr] gap-x-3 max-sm:grid-cols-1"><b className="text-white">{nameOf(c)}{COMMAND_INFO[c].argument && ` <${COMMAND_INFO[c].argument}>`}</b><span>{COMMAND_INFO[c].hint}</span></span>));
        break;
      case 'fps': case 'stats': {
        const on = meter !== id;
        setMeter(on ? id : 'off');
        onOff(on);
        break;
      }
      case 'noclip': engine.cheat({ noclip: !engine.noclip }); onOff(engine.noclip); break;
      case 'boxes': engine.showColliders(!engine.collidersShown); onOff(engine.collidersShown); break;
      case 'speed':
        if (first === undefined || first < 0.1 || first > 10) usage();
        else {
          engine.cheat({ haste: first });
          say(t('Vitesse multipliée par {0}', formatNumber(first)));
        }
        break;
      case 'time':
        if (first === undefined || first < 0 || first > 24) usage();
        else {
          // Une heure choisie n'a de sens que si le temps n'est pas fixé par les réglages.
          change({ time: 'cycle' });
          engine.setHour(first);
          say(t('Il est {0} h en ville.', formatNumber(first)));
        }
        break;
      case 'where': {
        const { x, y, z } = engine.player;
        say(`${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`);
        break;
      }
      case 'tp': {
        const target = first !== undefined && second !== undefined ? { x: first, z: second } : findPlace(argument, companies, engine);
        if (!target) {
          say(argument === '' ? t('Écrivez {0} {1}', nameOf(id), COMMAND_INFO[id].argument ?? '') : t('Aucun lieu ne correspond.'));
          break;
        }
        engine.travel(target);
        say(t('En route.'));
        break;
      }
      case 'grapes':
        if (first === undefined || first < 1 || first > 10_000) usage();
        else {
          change(({ grapes }) => ({ grapes: { ...grapes, total: grapes.total + Math.round(first) } }));
          say(t('Et {0} de plus.', pluralize(Math.round(first), 'grappe')));
        }
        break;
      case 'unlock':
        change({ rockets: 50, owned: [ALL_HATS, ...WARES.map((w) => w.id).filter((ware) => ware !== 'rocket')], gift: true });
        say(t('Toute la garde-robe est ouverte.'));
        break;
      case 'party': say(engine.fireworks(14) ? t('Pan !') : t('Il faut être dehors.')); break;
      case 'car': say(engine.summon(/^(?:camaro|zl1|bleue?|blue)$/i.test(argument.trim()) ? 'camaro' : /^rare$/i.test(argument.trim()) ? 'rare' : /^(?:v[ée]lo|bike)$/i.test(argument.trim()) ? 'bike' : 'car') ? t('Elle est garée devant vous.') : t('Il faut être dehors, et à pied.')); break;
      case 'song': {
        const named = findSong(argument);
        if (/^(?:ville|city)$/i.test(argument.trim())) {
          engine.audio.setSong(null);
          say(t('La musique suit de nouveau l’heure.'));
        } else if (named) {
          engine.audio.setSong(named);
          say(t('Vous écoutez {0}.', named.name));
        } else if (argument.trim() !== '') usage();
        else pickText('.json,application/json', (text) => {
          const song = parseSong(text);
          if (song) engine.audio.setSong(song);
          say(song ? t('Vous écoutez {0}.', song.name) : t('Ce fichier n’est pas un morceau du compositeur.'));
        });
        break;
      }
      case 'tour':
        setConsoleOpen(false);
        setLayers([{ kind: 'intro' }]);
        break;
      case 'restart':
        if (!/^(?:oui|yes|o|y)$/i.test(argument.trim())) {
          say(t('Raisins, tenues, canetons et niveau du café seront effacés, pas vos candidatures. Pour confirmer, écrivez {0} {1}', nameOf(id), COMMAND_INFO[id].argument ?? ''));
          break;
        }
        engine.goHome();
        restartSave();
        onRestart();
        break;
      case 'bases':
        say(...TRIAL_KINDS.map((kind) => <span key={kind} className="grid grid-cols-[10rem_1fr] gap-x-3"><b className="text-white">{trialName(kind)}</b><span>{TRIAL_INFO[kind].hint}</span></span>), t('Vos vraies données ne changent pas, et « {0} » y ramène.', nameOf('home')));
        break;
      case 'base': {
        const kind = findTrial(argument);
        if (kind) onBase(kind);
        else say(t('Base inconnue. Tapez « {0} » pour la liste.', nameOf('bases')));
        break;
      }
      case 'home':
        if (trial) onBase(null);
        else say(t('Vous êtes déjà sur vos données.'));
        break;
      case 'clear': setLines([]); break;
      case 'close': setConsoleOpen(false); break;
    }
  };

  const openOffer = useEffectEvent((url: string) => push({ kind: 'browser', url }));
  const device = useDevice();
  useEffect(() => watchKeyboard(), []);
  useEffect(() => (hasBrowser() ? interceptLinks((url) => openOffer(url)) : undefined), []);

  const choose = (choice: Choice) => {
    pop();
    const next = choice.do;
    if (next === null) return;
    if ('skip' in next) return;
    if ('panel' in next) openPanel(next.panel);
    else if ('guide' in next) {
      guide(next.guide);
    } else if ('track' in next) track(next.track);
    else if ('gift' in next) {
      change({ gift: true, hat: 'mandarin' });
      engine?.celebrate('small');
      toast.success(t('Nouveau dans votre garde-robe, {0}', HAT_NAMES.mandarin), { icon: <PixelIcon id="wardrobe" /> });
    } else push({ kind: 'company', ...next, desk: next.id });
  };

  const anchor = useCallback((element: HTMLElement | null) => engine?.follow(element), [engine]);
  const look = useCallback((id: string | null) => engine?.highlight(id), [engine]);
  const talk = () => engine?.audio.play('talk');
  const companyOf = (key: string): Company | undefined => companies.find((c) => c.key === key);
  const toSend = roomData.ready;
  const waiting = applications.filter((a) => a.status === pipeline.inbox.id).length;
  const quit = () => {
    remember();
    void navigate('/');
  };

  const patchLayer = (index: number, patch: Partial<Layer>) => setLayers((list) => list.map((l, i) => (i === index ? { ...l, ...patch } as Layer : l)));

  const openSheet = (id: string) => openPage(`/fiche?app=${encodeURIComponent(id)}`);
  const apply = (app: Application) => (hasBrowser() ? push({ kind: 'browser', url: app.url, applicationId: app.id }) : window.open(app.url, '_blank', 'noopener,noreferrer'));

  /** Pages affichées dans le décor, sous le canevas. */
  const renderPage = (layer: Layer, index: number) => {
    const page = (title: string, content: ReactNode) => <GamePage key={index} title={title} rect={stage} hidden={index < layers.length - 1}>{content}</GamePage>;
    switch (layer.kind) {
      case 'app': return page(layer.title, <EmbeddedApp path={layer.path} onClose={pop} onNavigate={(path) => patchLayer(index, { title: PATH_TITLES[path] ?? layer.title })} />);
      case 'browser': return page(PANEL_NAMES.browser, <BrowserPanel url={layer.url} applicationId={layer.applicationId} onClose={pop} />);
      case 'company': {
        const company = companyOf(layer.company);
        return company && page(company.name, (
          <CompanyPanel
            company={company}
            folder={layer.folder ?? 'current'}
            selected={layer.id}
            onSelect={(id) => patchLayer(index, { id })}
            onApply={apply}
            onSheet={openSheet}
          />
        ));
      }
      case 'post': return page(PANEL_NAMES.post, <PostPanel onSheet={openSheet} />);
      case 'ready': return page(PANEL_NAMES.ready, <ReadyPanel onApply={apply} onSheet={openSheet} />);
      case 'training': return page(PANEL_NAMES.training, <Training onClose={pop} onFinish={() => { change(({ trained }) => ({ trained: trained + 1 })); engine?.audio.play('success'); }} />);
      case 'map':
        return engine && page(t('Plan de {0}', TOWN), (
          <TownMap engine={engine} companies={companies} lots={lots} onTravel={travel} onGuide={(target) => { setLayers([]); guide(target); }} />
        ));
      default: return null;
    }
  };

  /** Dialogues et petits panneaux, par-dessus. */
  const renderPanel = (layer: Layer, index: number) => {
    if (index < layers.length - 1) return null;
    switch (layer.kind) {
      case 'talk':
        return <DialogueBox key={index} keys={save.keys} onChoice={choose} onLetter={talk} dialogue={dialogueFor(layer.npc, { companies, quests, progress, waiting, ready: toSend, due: reminders.dueCount, grapes: save.grapes.total, ducklings: save.ducklings.length, gift: save.gift, applications: applications.length, purse: purse(save), keys: { map: signOf('map', save.keys, device), sniff: signOf('sniff', save.keys, device), view: signOf('view', save.keys, device) } })} />;
      case 'reception': {
        const company = companyOf(layer.company);
        return company && <DialogueBox key={index} keys={save.keys} onChoice={choose} onLetter={talk} dialogue={receptionDialogue(company, (status) => pipeline.get(status).label, titleOf)} />;
      }
      case 'intro': return <DialogueBox key={index} keys={save.keys} dialogue={INTRO} onChoice={(choice) => closeIntro(choice.do === null)} onLetter={talk} />;
      case 'outro': return <DialogueBox key={index} keys={save.keys} dialogue={OUTRO} onChoice={closeOutro} onLetter={talk} />;
      case 'wardrobe': return <Panel key={index} place="side" title={PANEL_NAMES.wardrobe} onClose={pop}><Wardrobe save={save} level={progress?.level ?? 1} onWear={change} /></Panel>;
      case 'shop': return <Panel key={index} place="side" title={PANEL_NAMES.shop} onClose={pop}><Shop save={save} onBuy={purchase} /></Panel>;
      case 'bus': return engine && <Panel key={index} place="side" title={t('Prochain départ')} onClose={pop}><BusPanel from={layer.stop} open={engine.open} onGo={(to) => { setLayers([]); engine.takeBus(to); }} onMap={() => setLayers([{ kind: 'map' }])} /></Panel>;
      case 'report': return engine && <Panel key={index} title={t('Signaler un bug')} onClose={pop}><ReportPanel details={technical(engine, save)} /></Panel>;
      case 'trophies': return <Panel key={index} place="side" title={PANEL_NAMES.trophies} onClose={pop}><Trophies progress={progress} onLook={look} /></Panel>;
      case 'menu':
        return (
          <Panel key={index} title={t('Pause')} onClose={pop}>
            <PauseMenu save={save} onChange={change} onResume={pop} onHome={() => travel({ service: 'home' })} onQuit={quit} onReport={() => push({ kind: 'report' })} />
          </Panel>
        );
      default: return null;
    }
  };
  const reading = top !== undefined && PAGE_KINDS.has(top.kind);

  return (
    <div className="game relative isolate h-full overflow-hidden bg-[#1d2433] select-none" data-ready={engine !== null || undefined}>
      {layers.map(renderPage)}
      <div ref={container} className={cn('absolute inset-0 z-10', reading && 'pointer-events-none')} />
      {!engine && <Loading done={built} />}
      {engine && !top && (
        <div className="pointer-events-none absolute inset-0 z-20 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col items-start gap-4">
              <div className="flex flex-wrap items-stretch gap-3"><Status progress={progress} purse={purse(save)} /><Clock /></div>
              <QuestList quests={quests} tracked={save.tracked} onTrack={track} destination={destination && targetName(destination, companies)} onForget={() => setDestination(null)} />
            </div>
            <div className="flex flex-col items-end gap-3">
              <Minimap engine={engine} companies={companies} lots={lots} size={save.minimap} keys={save.keys} nose={save.owned.includes('nose')} street={place === null ? street : null} onResize={(minimap) => change({ minimap })} onOpen={() => push({ kind: 'map' })} />
              {save.rockets > 0 && <Rockets count={save.rockets} keys={save.keys} onFire={fire} />}
              <CornerButtons keys={save.keys} onMenu={() => push({ kind: 'menu' })} onNew={() => openPanel('new')} />
            </div>
          </div>
          {place && <div className="absolute inset-x-2 top-5 grid justify-items-center max-sm:top-auto max-sm:bottom-6"><PlaceBanner key={JSON.stringify(place)} icon={placeIcon(place)}>{placeName(place, companies)}</PlaceBanner></div>}
          {(riding !== null || flying || tour !== null) && (
            <div className="absolute inset-x-3 bottom-4 flex flex-col items-center gap-4 sm:bottom-6">
              {riding && <Dashboard icon={riding} speed={() => engine.speed} turbo={() => engine.turbo} keys={save.keys} onOut={() => engine.interact()} />}
              {flying && <FlightCard keys={save.keys} />}
              {tour !== null && <Tutorial key={tour} engine={engine} step={tour} keys={save.keys} state={{ place, closed }} onStep={stepTour} onQuit={quitTour} />}
            </div>
          )}
          {action && <Prompt text={promptFor(action, companies, titleOf, (status) => pipeline.get(status).label)} keys={save.keys} onPress={() => engine.interact()} anchor={anchor} />}
        </div>
      )}
      {reading && stage && <PageExit rect={stage} onClose={pop} />}
      {engine && layers.map(renderPanel)}
      {engine && (meter !== 'off' || trial) && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-30 flex flex-col items-start gap-2">
          {meter !== 'off' && <Meter engine={engine} detailed={meter === 'stats'} />}
          {trial && (
            <div className="g-card pointer-events-auto flex flex-wrap items-center gap-x-3 px-3 py-1.5 text-sm">
              <span className="font-semibold">{t('Base d’essai {0}', trialName(trial.kind))}</span>
              <button type="button" className="g-btn g-btn-small" onClick={() => onBase(null)}>{t('Revenir à mes données')}</button>
            </div>
          )}
        </div>
      )}
      {consoleOpen && <Console lines={lines} onRun={run} onClose={() => setConsoleOpen(false)} />}
    </div>
  );
}

/** Lieu ou entreprise dont le nom commence par ce texte, ou le contient. */
function findPlace(text: string, companies: readonly Company[], engine: Engine): { x: number; z: number; yaw?: number } | null {
  const wanted = normalizeText(text);
  if (wanted === '') return null;
  const places: [string, Target][] = [
    ...SERVICE_SITES.map(({ id }): [string, Target] => [targetName({ service: id }, []), { service: id }]),
    [targetName({ spot: 'port' }, []), { spot: 'port' }], [targetName({ spot: 'market' }, []), { spot: 'market' }], ...(engine.open ? [[FAR_NAME, { spot: 'far' }] as [string, Target]] : []), ...companies.map((c): [string, Target] => [c.name, { company: c.key }]),
  ];
  const named = places.map(([name, target]) => [normalizeText(name), target] as const);
  const found = named.find(([name]) => name.startsWith(wanted)) ?? named.find(([name]) => name.includes(wanted));
  return found ? engine.locate(found[1]) : null;
}

/** Ce qui aide à comprendre un bug, sans rien dire du suivi. */
function technical(engine: Engine, save: Save): string {
  const { fps, low, position: { x, y, z }, calls, triangles, pixels } = engine.stats();
  return [
    `${fps.toFixed(0)} FPS (1 % : ${low.toFixed(0)}), ${calls} appels, ${triangles} triangles, ratio ${pixels.toFixed(2)}`,
    `${window.innerWidth} x ${window.innerHeight}, vue ${save.view}, ombres ${save.shadows ? 'oui' : 'non'}, ${engine.inside ? 'dans un bâtiment' : `en ${x.toFixed(0)} ${y.toFixed(0)} ${z.toFixed(0)}`}`,
    engine.graphics,
  ].join('\n');
}

function Loading({ done }: { done: number }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-[#8fd0e8]" role="status">
      <div className="grid justify-items-center gap-6 px-6 text-center">
        <PixelIcon id="fox" className="g-stack size-24 sm:size-28" />
        <PixelText className="w-[min(34rem,84vw)] text-white">{TOWN}</PixelText>
        <p className="font-display text-lg font-semibold">{done < 0.9 ? t('On empile les cubes…') : t('On allume les lampadaires…')}</p>
        <div className="h-4 w-64 max-w-[70vw] border-3 border-(--g-ink) bg-white" aria-hidden><div className="h-full bg-(--g-orange) transition-[width] duration-200" style={{ width: `${Math.round(done * 100)}%` }} /></div>
      </div>
    </div>
  );
}

interface PauseMenuProps {
  save: Save;
  onChange: (patch: Partial<Save>) => void;
  onResume: () => void;
  onHome: () => void;
  onQuit: () => void;
  onReport: () => void;
}

function PauseMenu({ save, onChange, onResume, onHome, onQuit, onReport }: PauseMenuProps) {
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="g-btn g-btn-main" onClick={onResume} autoFocus><Play /> {t('Reprendre')}</button>
        <button type="button" className="g-btn" onClick={() => onChange({ view: save.view === 'iso' ? 'follow' : 'iso' })}>{save.view === 'iso' ? <><Eye /> {t('Vue de dos')}</> : <><Box /> {t('Vue isométrique')}</>}</button>
        <button type="button" className="g-btn" onClick={onHome}><House /> {t('Rentrer chez moi')}</button>
        <button type="button" className="g-btn" onClick={onQuit}><LogOut /> {t('Quitter le jeu')}</button>
        <button type="button" className="g-btn sm:col-span-2" onClick={onReport}><Bug /> {t('Signaler un bug')}</button>
      </div>
      <div className="game-page space-y-3 border-3 border-line bg-surface p-4 text-fg">
        <label className="block text-sm font-medium">
          {t('Heure de la ville')}
          <select className="g-input mt-1" value={save.time} onChange={(e) => onChange({ time: e.target.value as TimeMode })}>
            {TIME_MODES.map((mode) => <option key={mode} value={mode}>{TIME_LABELS[mode]}</option>)}
          </select>
        </label>
        <Switch checked={save.sound} onChange={(sound) => onChange({ sound })} label={t('Bruitages')} />
        <Switch checked={save.music} onChange={(music) => onChange({ music })} label={t('Musique')} />
        <Switch checked={save.shadows} onChange={(shadows) => onChange({ shadows })} label={t('Ombres')} />
      </div>
      <div>
        <h3 className="mb-2 font-display font-bold">{t('Commandes')}</h3>
        <Controls keys={save.keys} onKeys={(keys) => onChange({ keys })} />
      </div>
    </div>
  );
}


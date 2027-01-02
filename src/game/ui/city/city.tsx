import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Trial, TrialKind } from '@shared/trials';
import { isTypingTarget, useWindowKeydown } from '@/hooks/use-hotkeys';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { trialName } from '../../console';
import type { Engine } from '../../engine';
import { interceptLinks } from '../../links';
import type { Target } from '../../quests';
import { updateSave } from '../../save';
import { Console, Meter } from '../console';
import { useDevice, watchKeyboard } from '../device';
import { dossierOf } from '../panels';
import { STEPS } from '../tutorial';
import { hasBrowser } from '../web-view';
import { PageExit } from '../window';
import type { MeterKind } from './commands';
import { eventsOf } from './events';
import { HeadsUp } from './heads-up';
import { isPage, viewOf, type Layer } from './layers';
import { Loading } from './loading';
import { movesOf, type CityState } from './moves';
import { CityOverlay } from './overlays';
import { CityPage } from './pages';
import { useCityData, type CityData } from './use-city-data';
import { useConsole } from './use-console';
import { useEngine } from './use-engine';
import { useLayers, type Layers } from './use-layers';
import { useOffers, useQuestDone, useRewards, useTracking } from './use-news';
import { useSave } from './use-save';
import { useTour, type Tour } from './use-tour';

interface CityProps {
  trial: Trial | null;
  /** Ouvre une base d'essai ; null : revient à la vraie. */
  onBase: (kind: TrialKind | null) => void;
  onRestart: () => void;
}

/** Entreprise supprimée ou renommée : sa fenêtre n'a plus rien à montrer. */
function showable(layer: Layer, { ready, companyOf, offers }: CityData): boolean {
  // Triée d'ici ou d'ailleurs, l'offre n'est plus à lire.
  if (ready && layer.kind === 'offer') return offers.includes(layer.id);
  if (!ready || (layer.kind !== 'company' && layer.kind !== 'reception')) return true;
  const company = companyOf(layer.company);
  return company !== undefined && (layer.kind === 'reception' || dossierOf(company, layer.folder ?? 'current', layer.id) !== undefined);
}

/** Échap, ou la touche du plan sur le plan, referme la fenêtre du dessus. */
function useClosing({ top, pop }: Layers, tour: Tour, mapKey: string): void {
  useWindowKeydown((e) => {
    if (!top || e.defaultPrevented) return;
    const closes = e.key === 'Escape' || (top.kind === 'map' && e.code === mapKey && !isTypingTarget(e.target));
    // La fiche et les confirmations de R-Tracker se ferment d'abord.
    if (!closes || document.querySelector('[role="dialog"], [role="menu"]')) return;
    e.preventDefault();
    if (top.kind === 'intro') tour.closeIntro(false);
    else if (top.kind === 'outro') tour.closeOutro();
    else pop();
  });
}

/** Un lien vers le web s'ouvre dans le navigateur du jeu, s'il y en a un. */
function useWebLinks({ push }: Layers): void {
  const open = useEffectEvent((url: string) => push({ kind: 'browser', url }));
  useEffect(() => (hasBrowser() ? interceptLinks((url) => open(url)) : undefined), []);
}

/** La ville : le suivi, le moteur, et les fenêtres par-dessus. */
export function City({ trial, onBase, onRestart }: CityProps) {
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const [save, change] = useSave();
  const [destination, setDestination] = useState<Target | null>(null);
  const device = useDevice();
  const data = useCityData(save, trial?.kind ?? null);
  const layers = useLayers(save.met ? [] : [{ kind: 'intro' }], (layer) => showable(layer, data));
  const city: CityState = { save, change, data, layers, device, setDestination };
  const { engine, built, ...around } = useEngine({ container, data, save, trial: trial !== null, events: (built) => eventsOf(built, city, movesOf(built, city), () => terminal.show()) });
  const moves = movesOf(engine, city);
  const tour = useTour(engine, { save, change, quests: data.quests, layers });
  const terminal = useConsole(engine && { engine, companies: data.companies, trial, change, onBase, onRestart }, () => layers.reset({ kind: 'intro' }));

  useTracking(engine, data, moves.guide);
  useOffers(engine, data.offers, save.met && tour.step === null);
  useRewards(engine, data.progress);
  const followed = data.quests.find((q) => q.id === save.tracked);
  useQuestDone(followed, { tracking: save.tracked !== null, watching: engine !== null && data.settled, onDone: () => change({ tracked: null }) });
  useClosing(layers, tour, save.keys.map);
  useWebLinks(layers);
  useEffect(() => watchKeyboard(), []);

  const goal = (tour.step === null ? null : STEPS[tour.step].guide) ?? destination ?? followed?.target ?? null;
  useEffect(() => engine?.guide(goal), [engine, goal]);
  const { list, top } = layers;
  useEffect(() => {
    engine?.setPaused(list.length > 0 || terminal.shown);
    engine?.show(viewOf(list));
  }, [engine, list, terminal.shown]);

  const quit = () => {
    if (engine) updateSave({ position: engine.outside });
    void navigate('/');
  };
  const reading = isPage(top);
  return (
    <div className="game relative isolate h-full overflow-hidden bg-[#1d2433] select-none" data-ready={engine !== null || undefined}>
      {list.map((layer, index) => <CityPage key={index} layer={layer} index={index} city={city} moves={moves} engine={engine} stage={around.stage} />)}
      <div ref={container} className={cn('absolute inset-0 z-10', reading && 'pointer-events-none')} />
      {!engine && <Loading done={built} />}
      {engine && !top && <HeadsUp engine={engine} city={city} moves={moves} around={around} tour={tour} destination={destination} />}
      {reading && around.stage && <PageExit rect={around.stage} onClose={layers.pop} />}
      {engine && top && <CityOverlay key={list.length - 1} layer={top} city={city} moves={moves} engine={engine} tour={tour} onQuit={quit} />}
      {engine && <Corner engine={engine} meter={terminal.meter} trial={trial} onHome={() => onBase(null)} />}
      {terminal.shown && <Console lines={terminal.lines} onRun={terminal.run} onClose={terminal.hide} />}
    </div>
  );
}

/** En bas à gauche : les mesures demandées, et le rappel d'une base d'essai. */
function Corner({ engine, meter, trial, onHome }: { engine: Engine; meter: MeterKind | null; trial: Trial | null; onHome: () => void }) {
  if (!meter && !trial) return null;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-30 flex flex-col items-start gap-2">
      {meter && <Meter engine={engine} detailed={meter === 'stats'} />}
      {trial && (
        <div className="g-card pointer-events-auto flex flex-wrap items-center gap-x-3 px-3 py-1.5 text-sm">
          <span className="font-semibold">{t('Base d’essai {0}', trialName(trial.kind))}</span>
          <button type="button" className="g-btn g-btn-small" onClick={onHome}>{t('Revenir à mes données')}</button>
        </div>
      )}
    </div>
  );
}

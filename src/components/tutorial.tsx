import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { Application } from '@shared/schema';
import { isTypingTarget } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { useTourGuard } from '@/hooks/use-tour-guard';
import { cn } from '@/lib/cn';
import { closeTutorial, useTourApplicationIds, useTutorialOpen } from '@/lib/dialogs';
import { t } from '@/lib/i18n';
import { useApplications, useBulkDelete, useLoadTourSample, usePipeline, useUpdateApplication } from '@/lib/queries';
import { cardPosition } from '@/lib/tour-position';
import { KeepOrDelete } from './tour/keep-or-delete';
import { Spotlight } from './tour/spotlight';
import { StepContent } from './tour/step-content';
import { STEPS, type TourContext, type TourStep, type TourTools } from './tour/steps';
import { companyFilled, historySelected, useForeignLayer, useHeldBox, usePolled, useTargetBox } from './tour/use-target';

/** Les candidatures créées pendant la visite et toujours là, dans l'ordre de création. */
function useCreatedApplications() {
  const { data: apps } = useApplications();
  const ids = useTourApplicationIds();
  return ids.flatMap((id) => apps?.find((a) => a.id === id) ?? []);
}

/** Vrai quand des candidatures d'exemple sont affichées : chargées dès la deuxième étape, pour remplir le tableau de bord. */
function useSample(index: number): boolean {
  const { mutate: loadSample, data: loaded } = useLoadTourSample();
  const sampleAsked = useRef(false);
  useEffect(() => {
    if (index === 0 || sampleAsked.current) return;
    sampleAsked.current = true;
    loadSample();
  }, [index, loadSample]);
  return (loaded?.applications ?? 0) > 0;
}

/** À l'étape du tri : la candidature était à trier, et ne l'est plus. */
function useTriaged(index: number, created: Application | undefined, inboxId: string): boolean {
  const [waiting, setWaiting] = useState({ index, seen: false });
  if (waiting.index !== index) setWaiting({ index, seen: false });
  else if (STEPS[index].id === 'triage' && !waiting.seen && created?.status === inboxId) setWaiting({ index, seen: true });
  return waiting.index === index && waiting.seen && created !== undefined && created.status !== inboxId;
}

/** La bulle grandit aussi après coup (texte chargé, indication) : sans remesure elle sortirait de l'écran. */
function useHeight(card: RefObject<HTMLDivElement | null>): number {
  const [height, setHeight] = useState(240);
  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [card]);
  return height;
}

/** Ouvre la page de l'étape, et la vue qu'elle montre. */
function useStepRoute(step: TourStep): void {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const view = new URLSearchParams(search).get('vue');
  useEffect(() => {
    if (!step.route) return;
    if (pathname === step.route && (!step.view || view === step.view)) return;
    void navigate(step.view ? `${step.route}?vue=${step.view}` : step.route);
  }, [step, pathname, view, navigate]);
}

/** Passe à l'étape suivante une fois l'action faite. Revenir sur une étape faite ne relance rien. */
function useAutoAdvance(index: number, active: boolean, done: boolean, setIndex: Dispatch<SetStateAction<number>>): void {
  const [entry, setEntry] = useState({ index, done });
  if (entry.index !== index) setEntry({ index, done });
  const advance = active && !(entry.index === index && entry.done);
  useEffect(() => {
    if (!advance) return;
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, STEPS.length - 1)), 450);
    return () => clearTimeout(timer);
  }, [advance, setIndex]);
}

function Tour() {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const sheetActions = useSheetActions();
  const { inbox } = usePipeline();
  const update = useUpdateApplication();
  const allCreated = useCreatedApplications();
  // La visite suit la première ; les autres ne comptent qu'au moment de quitter.
  const created = allCreated.at(0);
  const sheet = new URLSearchParams(search).get('app');
  const companyTyped = usePolled(companyFilled, step.id === 'company');
  const historyOpen = usePolled(historySelected, step.id === 'open-tracking');
  const remove = useBulkDelete();
  const [asking, setAsking] = useState(false);
  const triaged = useTriaged(index, created, inbox.id);
  const sample = useSample(index);
  const known = { pathname, sheet, created, companyTyped, triaged, inbox, historyOpen, sample };
  const selector = typeof step.target === 'function' ? step.target({ ...known, targetFound: false }) : step.target;
  const { box, found } = useTargetBox(selector, step.reveal);
  const shown = useHeldBox(box, found, Boolean(step.placeInside), selector);
  const ctx: TourContext = { ...known, targetFound: found };
  const done = step.action ? step.action.done(ctx) : true;
  const sheetExpected = Boolean(step.inSheet || step.closesSheet || step.id === 'create');
  const layered = useForeignLayer(selector, sheetExpected);
  const waitingAction = Boolean(step.action) && !done && found;
  useTourGuard(!asking && !layered && (Boolean(step.lock) || waitingAction), step.lock ? undefined : selector, step.id === 'create');
  const card = useRef<HTMLDivElement>(null);
  const height = useHeight(card);
  const tools: TourTools = {
    openNew: () => sheetActions.openNew(),
    navigate: (to) => void navigate(to),
    moveToInbox: (id) => update.mutate({ id, patch: { status: inbox.id } }),
  };

  useStepRoute(step);

  const createdId = created?.id;
  useEffect(() => {
    if (asking) return;
    if (step.inSheet && sheet === null && createdId) sheetActions.open(createdId);
    if (step.closesSheet && sheet !== null) sheetActions.close();
  }, [step, sheet, createdId, sheetActions, asking]);

  useAutoAdvance(index, !asking && Boolean(step.action) && done, done, setIndex);

  // Pas de prise de focus pendant une saisie.
  useEffect(() => {
    if (!isTypingTarget(document.activeElement)) card.current?.focus();
  }, [index, asking]);

  const go = (next: number) => setIndex(Math.min(Math.max(next, 0), STEPS.length - 1));
  const finish = () => {
    if (created && !asking) setAsking(true);
    else closeTutorial();
  };
  const deleteCreated = () => {
    if (!created) return;
    if (allCreated.some((a) => a.id === sheet)) sheetActions.close();
    remove.mutate(allCreated.map((a) => a.id), {
      onSuccess: () => {
        toast.success(allCreated.length > 1 ? t('Candidatures supprimées') : t('{0} supprimée', created.company));
        closeTutorial();
      },
    });
  };

  return createPortal(
    <>
      <Spotlight box={box} emphasis={Boolean(step.emphasis) && !done && !asking} hidden={layered} />
      <div
        ref={card}
        data-tour-card
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finish();
        }}
        className={cn('pointer-events-auto fixed z-[61] rounded-2xl [-webkit-app-region:no-drag] bg-surface p-5 shadow-2xl ring-1 ring-line transition-[top,left] duration-200 focus:outline-none', layered && 'invisible')}
        style={cardPosition(shown.box, { height }, { width: window.innerWidth, height: window.innerHeight }, shown.inside)}
      >
        {asking && created ? (
          <KeepOrDelete companies={allCreated.map((a) => a.company)} pending={remove.isPending} onKeep={closeTutorial} onDelete={deleteCreated} />
        ) : (
          <StepContent index={index} ctx={ctx} done={done} onGo={go} onFix={() => step.fix?.run(ctx, tools)} onFinish={finish} />
        )}
      </div>
    </>,
    document.body,
  );
}

export function TutorialDialog() {
  return useTutorialOpen() ? <Tour /> : null;
}

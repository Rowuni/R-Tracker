import { ArrowLeft, ArrowRight, MousePointerClick, X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { isTypingTarget } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { closeTutorial, useTourApplicationIds, useTutorialOpen } from '@/lib/dialogs';
import { useApplications, useBulkDelete, useLoadTourSample, usePipeline, useUpdateApplication } from '@/lib/queries';
import { useTourGuard } from '@/hooks/use-tour-guard';
import { cardPosition, type TargetBox } from '@/lib/tour-position';
import { STEPS, type TourContext, type TourTools } from './tour/steps';
import { Button } from './ui/button';
import { t } from '@/lib/i18n';

const PADDING = 6;
const BAR_PADDING = 3;
/** La même avec ou sans cible : deux teintes proches se verraient au changement d'étape. */
const VEIL = 'rgb(10 12 16 / 0.5)';
/** Le temps qu'une page ou la fiche s'affiche, la surbrillance reste où elle était. */
const SETTLE_MS = 600;

/** Le menu existe en double (barre latérale et mobile). */
function findTarget(selector: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

const sameBox = (a: TargetBox | null, b: TargetBox | null) =>
  a === b || (a !== null && b !== null && Math.abs(a.top - b.top) < 1 && Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1);

function reveal(element: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
  // Trop haute pour tenir, mais son début est à l'écran : défiler ferait croire à un changement de page.
  if (rect.height > window.innerHeight && rect.top >= 0 && rect.top < window.innerHeight / 2) return;
  element.scrollIntoView({ block: rect.height > window.innerHeight * 0.8 ? 'start' : 'center', inline: 'nearest' });
}

/**
 * Tant que la nouvelle cible n'est pas trouvée, `box` garde la précédente, pour glisser de l'une à l'autre ;
 * `found` ne concerne que la cible demandée.
 */
function useTargetBox(selector: string | undefined, hidden: string | undefined) {
  // Avec sa cible : une cible absente ne doit pas hériter de la place de la précédente.
  const [measured, setMeasured] = useState<{ selector: string; box: TargetBox | null } | null>(null);
  useEffect(() => {
    if (!selector) return;
    let frame = 0;
    let revealed = false;
    let clicked = false;
    let last: TargetBox | null | undefined;
    const start = performance.now();
    const tick = () => {
      const element = findTarget(selector);
      if (element && !revealed) {
        reveal(element);
        revealed = true;
      }
      // Une seule fois : l'utilisateur peut ensuite changer d'onglet.
      if (!element && hidden && !clicked) {
        const opener = findTarget(hidden);
        opener?.click();
        clicked = opener !== null;
      }
      const rect = element?.getBoundingClientRect();
      const next = element && rect
        ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height, inBar: element.closest('[data-titlebar]') !== null }
        : null;
      const settling = next === null && last === undefined && performance.now() - start < SETTLE_MS;
      if (!settling && (last === undefined || !sameBox(next, last))) {
        last = next;
        setMeasured({ selector, box: next });
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [selector, hidden]);
  if (!selector && measured) setMeasured(null);
  const box = selector ? (measured?.box ?? null) : null;
  return { box, found: box !== null && measured?.selector === selector };
}

/** Lit la page à intervalle régulier : ce que l'utilisateur y fait n'est pas dans l'état de la visite. */
function usePolled(read: () => boolean, active: boolean): boolean {
  const [value, setValue] = useState(false);
  const poll = useEffectEvent(() => setValue(read()));
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(poll);
    const timer = setInterval(poll, 200);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return active && value;
}

const companyFilled = () => Boolean(document.querySelector<HTMLInputElement>('#f-company')?.value.trim());
const historySelected = () => document.querySelector('[data-tour="tab-history"][aria-selected="true"]') !== null;

/** Fenêtre ou menu que l'étape n'attend pas : la visite s'efface le temps qu'il soit ouvert. */
function foreignLayer(selector: string | undefined, sheetExpected: boolean): boolean {
  const layers = document.querySelectorAll('[role="dialog"]:not([data-tour-card]), [role="alertdialog"], [role="menu"]');
  return Array.from(layers).some((layer) => {
    if (sheetExpected && layer.matches('[data-tour="sheet"]')) return false;
    return !selector || !(layer.matches(selector) || layer.querySelector(selector));
  });
}

/**
 * Suit les fenêtres à l'instant où elles s'ouvrent et se ferment : relues par intervalles,
 * la page s'éclaircirait entre la disparition de leur fond et le retour du voile.
 */
function useForeignLayer(selector: string | undefined, sheetExpected: boolean): boolean {
  const [layered, setLayered] = useState(false);
  useEffect(() => {
    const read = () => setLayered(foreignLayer(selector, sheetExpected));
    const first = setTimeout(read);
    // Affiché avant la prochaine image.
    const observer = new MutationObserver(() => flushSync(read));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(first);
      observer.disconnect();
    };
  }, [selector, sheetExpected]);
  return layered;
}

/** La bulle reste où elle était quand sa cible disparaît (offre triée) : pas d'aller-retour par le centre. */
function useHeldBox(box: TargetBox | null, found: boolean, inside: boolean, selector: string | undefined) {
  const [held, setHeld] = useState<{ selector: string; box: TargetBox; inside: boolean } | null>(null);
  if (found && box && selector && held?.box !== box) setHeld({ selector, box, inside });
  if (box) return { box, inside };
  return held && held.selector === selector ? held : { box: null, inside };
}

interface SpotlightProps {
  box: TargetBox | null;
  emphasis: boolean;
  /** Une fenêtre est ouverte : son propre fond prend le relais. */
  hidden: boolean;
}

function Spotlight({ box, emphasis, hidden }: SpotlightProps) {
  // Fondu un peu après le fond de la fenêtre qui s'ouvre ; retour immédiat quand il disparaît.
  const fade = hidden ? 'opacity-0 transition-opacity delay-50 duration-150 ease-out' : undefined;
  const padding = box?.inBar ? BAR_PADDING : PADDING;
  const frame = box && { top: box.top - padding, left: box.left - padding, width: box.width + 2 * padding, height: box.height + 2 * padding };
  const hole = frame && !box.inBar;
  return (
    <>
      {/* Sous la barre de titre : les boutons de la fenêtre, dessinés par le système, ne s'assombrissent pas. */}
      <div aria-hidden data-tour-veil className={cn('pointer-events-none fixed inset-0 z-[60] [clip-path:inset(var(--titlebar)_0_0_0)]', fade)}>
        {hole ? (
          <div
            key="hole"
            className={cn('fixed rounded-xl ring-2 ring-accent transition-all duration-200', emphasis && 'bg-white/15 ring-4 ring-white')}
            style={{ ...frame, boxShadow: `0 0 0 9999px ${VEIL}` }}
          >
            {emphasis && <div className="absolute inset-0 rounded-xl animate-tour-pulse" />}
          </div>
        ) : (
          <div key="veil" className="fixed inset-0" style={{ background: VEIL }} />
        )}
      </div>
      {frame && box.inBar && <div aria-hidden className={cn('pointer-events-none fixed z-[60] rounded-lg ring-2 ring-accent', fade)} style={frame} />}
    </>
  );
}

interface KeepOrDeleteProps {
  companies: readonly string[];
  pending: boolean;
  onKeep: () => void;
  onDelete: () => void;
}

/** Jamais de suppression sans demander : l'offre saisie pour essayer peut être une vraie. */
function KeepOrDelete({ companies, pending, onKeep, onDelete }: KeepOrDeleteProps) {
  const several = companies.length > 1;
  return (
    <>
      <h2 id="tour-title" className="font-display text-lg font-semibold tracking-tight text-fg">{several ? t('Garder ces candidatures ?') : t('Garder cette candidature ?')}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {several
          ? t('Vous avez créé {0} pendant la visite. Supprimez-les si c’étaient des essais, gardez-les si ces offres vous intéressent vraiment.', companies.map((c) => `« ${c} »`).join(', '))
          : t('Vous avez créé « {0} » pendant la visite. Supprimez-la si c’était un essai, gardez-la si cette offre vous intéresse vraiment.', companies[0])}
      </p>
      <div className="mt-5 flex items-center justify-between gap-2">
        <Button variant="ghost" className="hover:text-rose-600" onClick={onDelete} disabled={pending}>{several ? t('Les supprimer') : t('La supprimer')}</Button>
        <Button variant="primary" onClick={onKeep} disabled={pending}>{several ? t('Les garder') : t('La garder')}</Button>
      </div>
    </>
  );
}

/** Les candidatures créées pendant la visite et toujours là, dans l'ordre de création. */
function useCreatedApplications() {
  const { data: apps } = useApplications();
  const ids = useTourApplicationIds();
  return ids.flatMap((id) => apps?.find((a) => a.id === id) ?? []);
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
  const { mutate: loadSample, data: loaded } = useLoadTourSample();
  const sampleAsked = useRef(false);
  // Dès la deuxième étape, pour que le tableau de bord ait quelque chose à montrer.
  useEffect(() => {
    if (index === 0 || sampleAsked.current) return;
    sampleAsked.current = true;
    loadSample();
  }, [index, loadSample]);

  const [waiting, setWaiting] = useState({ index, seen: false });
  if (waiting.index !== index) setWaiting({ index, seen: false });
  else if (step.id === 'triage' && !waiting.seen && created?.status === inbox.id) setWaiting({ index, seen: true });
  const triaged = waiting.index === index && waiting.seen && created !== undefined && created.status !== inbox.id;

  const sample = (loaded?.applications ?? 0) > 0;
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
  const [height, setHeight] = useState(240);
  const last = index === STEPS.length - 1;
  const tools: TourTools = {
    openNew: () => sheetActions.openNew(),
    navigate: (to) => void navigate(to),
    moveToInbox: (id) => update.mutate({ id, patch: { status: inbox.id } }),
  };

  const view = new URLSearchParams(search).get('vue');
  useEffect(() => {
    if (!step.route) return;
    if (pathname === step.route && (!step.view || view === step.view)) return;
    void navigate(step.view ? `${step.route}?vue=${step.view}` : step.route);
  }, [step, pathname, view, navigate]);

  const createdId = created?.id;
  useEffect(() => {
    if (asking) return;
    if (step.inSheet && sheet === null && createdId) sheetActions.open(createdId);
    if (step.closesSheet && sheet !== null) sheetActions.close();
  }, [step, sheet, createdId, sheetActions, asking]);

  // Revenir sur une étape faite ne relance rien.
  const [entry, setEntry] = useState({ index, done });
  if (entry.index !== index) setEntry({ index, done });
  const advance = !asking && Boolean(step.action) && done && !(entry.index === index && entry.done);
  useEffect(() => {
    if (!advance) return;
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, STEPS.length - 1)), 450);
    return () => clearTimeout(timer);
  }, [advance]);

  // La bulle grandit aussi après coup (texte chargé, indication) : sans remesure elle sortirait de l'écran.
  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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
  const hint = step.action && (typeof step.action.hint === 'function' ? step.action.hint(ctx) : step.action.hint);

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
          <>
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-medium text-muted">{t('Étape {0} sur {1}', index + 1, STEPS.length)}</p>
              <button type="button" onClick={finish} className="-m-1 rounded-md p-1 text-muted hover:bg-subtle hover:text-fg" aria-label={t('Quitter la visite')}>
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
            </div>
            <h2 id="tour-title" className="mt-4 font-display text-lg font-semibold tracking-tight text-fg">{step.title}</h2>
            <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted">{typeof step.body === 'function' ? step.body(ctx) : step.body}</div>
            {hint && (
              <p className={cn('mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm', done ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-accent/10 text-fg')}>
                <MousePointerClick className="size-4 shrink-0" /> {done ? t('Bravo !') : hint}
              </p>
            )}
            {step.fix?.when(ctx) && (
              <Button size="sm" variant="ghost" className="mt-2 -ml-2.5 text-accent" onClick={() => step.fix?.run(ctx, tools)}>{step.fix.label(ctx)}</Button>
            )}
            <div className="mt-5 flex items-center justify-between gap-2">
              {index === 0
                ? <Button variant="ghost" onClick={finish}>{t('Plus tard')}</Button>
                : <Button variant="ghost" onClick={() => go(index - 1)}><ArrowLeft /> {t('Précédent')}</Button>}
              {last && <Button variant="primary" onClick={finish}>{t('Terminer')}</Button>}
              {!last && step.action && !done && <Button onClick={() => go(index + 1)}>{t('Passer cette étape')}</Button>}
              {!last && (!step.action || done) && (
                <Button variant="primary" onClick={() => go(index + 1)}>{index === 0 ? t('Commencer') : t('Suivant')} <ArrowRight /></Button>
              )}
            </div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}

export function TutorialDialog() {
  return useTutorialOpen() ? <Tour /> : null;
}

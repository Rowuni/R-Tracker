import { ArrowLeft, ArrowRight, MousePointerClick, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { isTypingTarget } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { closeTutorial, useTutorialOpen } from '@/lib/dialogs';
import { useApplications, usePipeline, useUpdateApplication } from '@/lib/queries';
import { STEPS, type TourContext, type TourTools } from './tour/steps';
import { Button } from './ui/button';
import { t } from '@/lib/i18n';

/* ------------------------------- Placement -------------------------------- */

const CARD_WIDTH = 352;
const GAP = 14;
const MARGIN = 12;
const PADDING = 6;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Premier élément visible qui correspond (le menu existe en double : barre latérale et menu mobile). */
function findTarget(selector: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (a !== null && b !== null && Math.abs(a.top - b.top) < 1 && Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1);

/** Amène l'élément à l'écran s'il n'y est pas : centré, ou par le haut s'il est plus grand que l'écran. */
function reveal(element: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
  element.scrollIntoView({ block: rect.height > window.innerHeight * 0.8 ? 'start' : 'center', inline: 'nearest' });
}

/** Suit la position de l'élément visé (défilement, page qui se charge, panneau qui s'ouvre). */
function useTargetBox(selector: string | undefined): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    if (!selector) return;
    let frame = 0;
    let revealed = false;
    let last: Box | null = null;
    const tick = () => {
      const element = findTarget(selector);
      if (element && !revealed) {
        reveal(element);
        revealed = true;
      }
      const rect = element?.getBoundingClientRect();
      const next = rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null;
      if (!sameBox(next, last)) {
        last = next;
        setBox(next);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [selector]);
  return selector ? box : null;
}

/** Le champ contient du texte (relu régulièrement : il peut apparaître, être rempli ou vidé à tout moment). */
function useFieldFilled(selector: string, active: boolean): boolean {
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (!active) return;
    const read = () => setFilled(Boolean(document.querySelector<HTMLInputElement>(selector)?.value.trim()));
    read();
    const timer = setInterval(read, 200);
    return () => clearInterval(timer);
  }, [selector, active]);
  return active && filled;
}

/**
 * À droite de l'élément si la place le permet, sinon dessous, dessus, puis à gauche ; toujours dans l'écran.
 * Sans place autour d'un grand élément, `inside` pose la bulle dans son coin en haut à droite.
 */
function cardPosition(box: Box | null, height: number, inside = false): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_WIDTH, vw - 2 * MARGIN);
  if (!box) return { width, top: Math.max(MARGIN, (vh - height) / 2), left: (vw - width) / 2 };
  const clampTop = (top: number) => Math.min(Math.max(MARGIN, top), vh - height - MARGIN);
  const clampLeft = (left: number) => Math.min(Math.max(MARGIN, left), vw - width - MARGIN);
  const right = box.left + box.width + GAP;
  if (right + width <= vw - MARGIN) return { width, left: right, top: clampTop(box.top) };
  if (box.top + box.height + GAP + height <= vh - MARGIN) return { width, left: clampLeft(box.left), top: box.top + box.height + GAP };
  if (box.top - GAP - height >= MARGIN) return { width, left: clampLeft(box.left), top: box.top - GAP - height };
  if (box.left - GAP - width >= MARGIN) return { width, left: box.left - GAP - width, top: clampTop(box.top) };
  if (inside) return { width, left: clampLeft(box.left + box.width - width - GAP), top: clampTop(box.top + GAP) };
  return { width, left: clampLeft(box.left), top: vh - height - MARGIN };
}

/** Assombrit l'écran autour de l'élément visé ; l'élément où cliquer est teinté et bat. */
function Spotlight({ box, emphasis }: { box: Box | null; emphasis: boolean }) {
  if (!box) return <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] bg-zinc-950/50" />;
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none fixed z-[60] rounded-xl ring-2 ring-accent transition-all duration-200', emphasis && 'bg-white/15 ring-4 ring-white')}
      style={{
        top: box.top - PADDING, left: box.left - PADDING, width: box.width + 2 * PADDING, height: box.height + 2 * PADDING,
        boxShadow: '0 0 0 9999px rgb(10 12 16 / 0.5)',
      }}
    >
      {emphasis && <div className="absolute inset-0 rounded-xl animate-tour-pulse" />}
    </div>
  );
}

/* --------------------------------- Visite --------------------------------- */

/** Candidature créée pendant la visite : la première absente de la liste du départ. */
function useCreatedApplication() {
  const { data: apps } = useApplications();
  const [startIds, setStartIds] = useState<ReadonlySet<string> | null>(null);
  if (!startIds && apps) setStartIds(new Set(apps.map((a) => a.id)));
  return startIds ? apps?.find((a) => !startIds.has(a.id)) : undefined;
}

function Tour() {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const sheetActions = useSheetActions();
  const { inbox } = usePipeline();
  const update = useUpdateApplication();
  const created = useCreatedApplication();
  const sheet = new URLSearchParams(search).get('app');
  const companyTyped = useFieldFilled('#f-company', step.id === 'company');

  // Tri : la candidature doit être passée par « À trier » pendant l'étape, puis en être sortie.
  const [waiting, setWaiting] = useState({ index, seen: false });
  if (waiting.index !== index) setWaiting({ index, seen: false });
  else if (step.id === 'triage' && !waiting.seen && created?.status === inbox.id) setWaiting({ index, seen: true });
  const triaged = waiting.index === index && waiting.seen && created !== undefined && created.status !== inbox.id;

  const known = { pathname, sheet, created, companyTyped, triaged, inbox };
  const selector = typeof step.target === 'function' ? step.target({ ...known, targetFound: false }) : step.target;
  const box = useTargetBox(selector);
  const ctx: TourContext = { ...known, targetFound: box !== null };
  const done = step.action ? step.action.done(ctx) : true;
  const card = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(240);
  const last = index === STEPS.length - 1;
  const tools: TourTools = {
    openNew: () => sheetActions.openNew(),
    navigate: (to) => void navigate(to),
    moveToInbox: (id) => update.mutate({ id, patch: { status: inbox.id } }),
  };

  // La page de l'étape s'affiche d'elle-même (ce qui ferme une fiche restée ouverte).
  useEffect(() => {
    if (step.route && pathname !== step.route) void navigate(step.route);
  }, [step.route, pathname, navigate]);

  // Revenir sur une étape de la fiche rouvre la candidature créée. Pour cliquer dans le menu, la fiche doit être fermée.
  const createdId = created?.id;
  useEffect(() => {
    if (step.inSheet && sheet === null && createdId) sheetActions.open(createdId);
    if (step.id.startsWith('open-') && sheet !== null) sheetActions.close();
  }, [step, sheet, createdId, sheetActions]);

  // Une action faite pendant l'étape fait passer à la suivante ; revenir sur une étape déjà faite ne relance rien.
  const [entry, setEntry] = useState({ index, done });
  if (entry.index !== index) setEntry({ index, done });
  const advance = Boolean(step.action) && done && !(entry.index === index && entry.done);
  useEffect(() => {
    if (!advance) return;
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, STEPS.length - 1)), 450);
    return () => clearTimeout(timer);
  }, [advance]);

  useLayoutEffect(() => {
    if (card.current) setHeight(card.current.offsetHeight);
  }, [index, box]);

  // La bulle prend le focus, sauf pendant une saisie : taper le nom de l'entreprise ne doit pas être interrompu.
  useEffect(() => {
    if (!isTypingTarget(document.activeElement)) card.current?.focus();
  }, [index]);

  const go = (next: number) => setIndex(Math.min(Math.max(next, 0), STEPS.length - 1));
  const finish = () => closeTutorial();
  const hint = step.action && (typeof step.action.hint === 'function' ? step.action.hint(ctx) : step.action.hint);

  return createPortal(
    <>
      <Spotlight box={box} emphasis={Boolean(step.emphasis) && !done} />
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
        className="pointer-events-auto fixed z-[61] rounded-2xl bg-surface p-5 shadow-2xl ring-1 ring-line transition-[top,left] duration-200 focus:outline-none"
        style={cardPosition(box, height, step.placeInside)}
      >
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
      </div>
    </>,
    document.body,
  );
}

/** Visite guidée de l'application, montée dans la mise en page quand on la lance. */
export function TutorialDialog() {
  return useTutorialOpen() ? <Tour /> : null;
}

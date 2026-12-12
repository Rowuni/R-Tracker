import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CalendarDays, Clock, ExternalLink, Globe, Hourglass, Inbox, Laptop, MapPin, PenLine, Sparkles,
  Undo2, Upload, Wallet,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { startOfWeek, todayISO } from '@shared/dates';
import type { Application } from '@shared/schema';
import { triagedDates } from '@shared/stats';
import { Button, buttonClasses, type ButtonVariant } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/field';
import { EmptyState, Kbd, PageHeader, PageLoader } from '@/components/ui/misc';
import { Stars } from '@/components/ui/stars';
import { isLayerOpen, isTypingTarget, useWindowKeydown } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { useTriage, type Triage } from '@/hooks/use-triage';
import { cn } from '@/lib/cn';
import { formatDate, hostname, pluralize } from '@/lib/format';
import { useApplications, useEvents, usePipeline, useSettings } from '@/lib/queries';
import { ratingFromKey, type TriageOrder } from '@/lib/triage';
import { t, tx } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
const UPCOMING = 6;

/* --------------------------------- Offre --------------------------------- */

interface Fact {
  icon: ReactNode;
  label: string;
  value: string;
}

function offerFacts(app: Application): Fact[] {
  const facts: Fact[] = [
    { icon: <MapPin />, label: t('Lieu'), value: app.location },
    { icon: <Laptop />, label: t('Mode de travail'), value: app.workMode ? WORK_MODE_LABELS[app.workMode] : '' },
    { icon: <Wallet />, label: t('Rémunération'), value: app.salary },
    { icon: <Clock />, label: t('Durée'), value: app.duration },
    { icon: <CalendarDays />, label: t('Début'), value: app.startDate ? formatDate(app.startDate) : '' },
    { icon: <Hourglass />, label: t('Date limite'), value: app.deadline ? formatDate(app.deadline) : '' },
    { icon: <Globe />, label: t('Source'), value: app.source },
  ];
  return facts.filter((f) => f.value !== '');
}

function Monogram({ name }: { name: string }) {
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent/12 font-display text-2xl font-semibold text-accent" aria-hidden>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

interface OfferCardProps {
  app: Application;
  onEdit: () => void;
  onRate: (value: number) => void;
  className?: string;
  style?: CSSProperties;
  onAnimationEnd?: () => void;
  /** Copie décorative d'une offre qui vient d'être classée. */
  ghost?: boolean;
}

function OfferCard({ app, onEdit, onRate, className, style, onAnimationEnd, ghost }: OfferCardProps) {
  const facts = offerFacts(app);
  return (
    <Card
      className={cn('flex min-h-[26rem] flex-col p-6 shadow-sm sm:p-8', className)}
      style={style}
      onAnimationEnd={onAnimationEnd}
      aria-hidden={ghost || undefined}
      inert={ghost || undefined}
    >
      <div className="flex items-start gap-4">
        <Monogram name={app.company} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-balance text-fg sm:text-3xl">{app.company}</h2>
          <p className="mt-0.5 text-base text-balance text-fg/75 sm:text-lg">{app.position || t('Poste non précisé')}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onEdit} className="shrink-0"><PenLine /> {t('Fiche')}</Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Stars value={app.interest} onChange={onRate} size="md" />
        {app.url && (
          <a href={app.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm', 'max-w-full shrink')}>
            <ExternalLink /> <span className="truncate">{t('Voir l’annonce sur {0}', hostname(app.url))}</span> <Kbd className="ml-1">O</Kbd>
          </a>
        )}
      </div>

      {facts.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-2">
          {facts.map((f) => (
            <li key={f.label} title={f.label} className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1.5 text-sm text-fg [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted">
              {f.icon} <span className="truncate">{f.value}</span>
            </li>
          ))}
        </ul>
      )}

      {app.notes && (
        <div className="mt-6 border-t border-line pt-5">
          <p className="mb-1.5 text-xs font-medium text-muted">{t('Notes')}</p>
          <p className="max-h-60 max-w-prose overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap text-fg/90">{app.notes}</p>
        </div>
      )}
      {app.tags.length > 0 && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-5">
          {app.tags.map((tag) => <span key={tag} className="rounded-md bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">{tag}</span>)}
        </div>
      )}
    </Card>
  );
}

/* -------------------------------- Décisions -------------------------------- */

type Direction = 'left' | 'right' | 'up' | 'down';

const OUT: Record<Direction, CSSProperties> = {
  left: { '--out-x': '-60%', '--out-r': '-6deg' } as CSSProperties,
  right: { '--out-x': '60%', '--out-r': '6deg' } as CSSProperties,
  up: { '--out-y': '-40%' } as CSSProperties,
  down: { '--out-y': '30%' } as CSSProperties,
};

interface Choice {
  key: string;
  keyLabel: string;
  direction: Direction;
  icon: ReactNode;
  label: string;
  hint: string;
  variant: ButtonVariant;
  run: () => Application | undefined;
}

function useChoices({ decide, skip }: Triage): Choice[] {
  const pipeline = usePipeline();
  const later = pipeline.inPhase('prospect').find((c) => c.id !== pipeline.inbox.id && c.id !== pipeline.ready.id);
  const keep = pipeline.ready.id === pipeline.inbox.id ? pipeline.first('sent') : pipeline.ready;
  const drop = pipeline.discard;
  return [
    {
      key: 'ArrowLeft', keyLabel: '←', direction: 'left', icon: <ArrowLeft />, label: t('Écarter'), hint: t('Classée dans « {0} »', drop.label),
      variant: 'danger', run: () => decide(drop.id),
    },
    { key: 'ArrowDown', keyLabel: '↓', direction: 'down', icon: <ArrowDown />, label: t('Plus tard'), hint: t('Revient en fin de file'), variant: 'ghost', run: skip },
    ...(later
      ? [{ key: 'ArrowUp', keyLabel: '↑', direction: 'up' as const, icon: <ArrowUp />, label: later.label, hint: t('À garder sous le coude'), variant: 'secondary' as const, run: () => decide(later.id) }]
      : []),
    { key: 'ArrowRight', keyLabel: '→', direction: 'right', icon: <ArrowRight />, label: keep.label, hint: t('Candidature à préparer'), variant: 'primary', run: () => decide(keep.id) },
  ];
}

interface Keys {
  choices: readonly Choice[];
  onChoice: (choice: Choice) => void;
  undo: () => void;
  rate: (value: number) => void;
  current: Application | undefined;
}

function useTriageKeys({ choices, onChoice, undo, rate, current }: Keys): void {
  useWindowKeydown((e) => {
    // defaultPrevented : les flèches servent déjà à un élément ciblé (les étoiles, par exemple).
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    if (isLayerOpen()) return;
    const key = e.key.toLowerCase();
    const choice = choices.find((c) => c.key === e.key);
    const rating = ratingFromKey(e);
    let handled = true;
    if (choice) onChoice(choice);
    else if (key === 'z') undo();
    else if (rating !== null) rate(rating);
    else if (key === 'o' && current?.url) window.open(current.url, '_blank', 'noopener,noreferrer');
    else handled = false;
    if (handled) e.preventDefault();
  });
}

function DecisionBar({ choices, onChoice }: { choices: readonly Choice[]; onChoice: (c: Choice) => void }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 mt-2 grid grid-cols-2 gap-2 bg-canvas/95 px-1 py-3 sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
      {choices.map((c) => (
        <Button
          key={c.key} variant={c.variant} title={c.hint}
          className="h-14 min-w-0 flex-col gap-0.5 sm:flex-row sm:gap-2"
          onClick={(e) => {
            // Après un clic à la souris, Espace ou Entrée ne doivent pas décider de l'offre suivante.
            if (e.detail > 0) e.currentTarget.blur();
            onChoice(c);
          }}
        >
          <span className="flex min-w-0 items-center gap-2">{c.icon} <span className="truncate">{c.label}</span></span>
          <Kbd className="hidden border-current/20 bg-transparent text-current opacity-70 lg:inline-flex">{c.keyLabel}</Kbd>
        </Button>
      ))}
    </div>
  );
}

/* ------------------------------ Progression ------------------------------ */

/** Offres triées cette semaine, comptées comme pour l'objectif du tableau de bord. */
function useTriagedThisWeek(): number {
  const { data: apps = [] } = useApplications();
  const { data: events = [] } = useEvents();
  const pipeline = usePipeline();
  const today = todayISO();
  return useMemo(() => {
    const weekStart = startOfWeek(today);
    return triagedDates(apps, events, pipeline).filter((d) => d >= weekStart).length;
  }, [apps, events, pipeline, today]);
}

function WeeklyGoal({ done, goal }: { done: number; goal: number }) {
  if (goal <= 0) return null;
  const ratio = Math.min(done / goal, 1);
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-surface px-3 py-1.5 ring-1 ring-line" title={t('Objectif d’offres triées cette semaine (réglable dans les paramètres)')}>
      <svg viewBox="0 0 36 36" className="size-6 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15" fill="none" strokeWidth="5" className="stroke-accent/15" />
        <circle
          cx="18" cy="18" r="15" fill="none" strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray={`${ratio * 100} 100`}
          className={cn('transition-[stroke-dasharray] duration-500', done >= goal ? 'stroke-emerald-500' : 'stroke-accent')}
        />
      </svg>
      <span className="text-sm text-fg"><strong className="font-semibold tabular-nums">{done}</strong><span className="text-muted"> {t('/ {0} cette semaine', goal)}</span></span>
    </div>
  );
}

function SessionProgress({ decided, waiting }: { decided: number; waiting: number }) {
  if (decided === 0) return null;
  const total = decided + waiting;
  return (
    <div className="mb-4 flex items-center gap-3 text-xs text-muted">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={decided} aria-label={t('Progression du tri')}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(decided / total) * 100}%` }} />
      </div>
      <span className="tabular-nums">{t('{0} / {1} pendant cette session', decided, total)}</span>
    </div>
  );
}

function Upcoming({ apps, onOpen }: { apps: readonly Application[]; onOpen: (id: string) => void }) {
  if (apps.length === 0) return null;
  return (
    <aside className="hidden lg:block">
      <h2 className="mb-3 text-sm font-semibold text-fg">{t('Ensuite')}</h2>
      <ol className="space-y-1">
        {apps.map((app) => (
          <li key={app.id}>
            <button type="button" onClick={() => onOpen(app.id)} className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-subtle">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-fg/85">{app.company}</span>
                <Stars value={app.interest} size="xs" className="shrink-0" />
              </span>
              <span className="block truncate text-xs text-muted">{app.position || t('Poste non précisé')}</span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function ShortcutHelp() {
  return (
    <p className="hidden flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted lg:flex">
      <span className="inline-flex items-center gap-1">{tx('{0}{1}{2}{3} décider', <Kbd>←</Kbd>, <Kbd>↓</Kbd>, <Kbd>↑</Kbd>, <Kbd>→</Kbd>)}</span>
      <span className="inline-flex items-center gap-1">{tx('{0}…{1} noter', <Kbd>1</Kbd>, <Kbd>5</Kbd>)}</span>
      <span className="inline-flex items-center gap-1">{tx('{0} ouvrir l’annonce', <Kbd>O</Kbd>)}</span>
      <span className="inline-flex items-center gap-1">{tx('{0} annuler', <Kbd>Z</Kbd>)}</span>
    </p>
  );
}

function AllSorted({ decided }: { decided: number }) {
  return (
    <EmptyState
      icon={<Inbox />}
      title={decided > 0 ? t('Tout est trié : {0} pendant cette session', pluralize(decided, 'décision')) : t('Aucune offre à trier')}
      description={t('Les offres importées ou trouvées par votre IA arrivent ici, pour décider de chacune en quelques secondes.')}
      action={
        <>
          <Link to="/assistant" className={buttonClasses('primary')}><Sparkles /> {t('Chercher des offres')}</Link>
          <Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer')}</Link>
        </>
      }
    />
  );
}

/* ---------------------------------- Page ---------------------------------- */

interface Leaving {
  app: Application;
  direction: Direction;
  /** Clé d'animation : deux départs successifs de la même offre rejouent l'animation. */
  key: number;
}

export function TriagePage() {
  const [order, setOrder] = useState<TriageOrder>('interest');
  const triage = useTriage(order);
  const sheet = useSheetActions();
  const { weeklyTriageGoal } = useSettings();
  const triagedThisWeek = useTriagedThisWeek();
  const { queue, current, decided, lastDecision, undo, rate } = triage;
  const choices = useChoices(triage);
  const [leaving, setLeaving] = useState<Leaving | null>(null);

  const onChoice = (choice: Choice) => {
    const app = choice.run();
    if (app) setLeaving({ app, direction: choice.direction, key: Date.now() });
  };
  useTriageKeys({ choices, onChoice, undo, rate, current });
  // File vide : l'animation de départ n'a plus de carte sur laquelle se jouer.
  if (!current && leaving) setLeaving(null);

  if (triage.isLoading) return <PageLoader />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Offres à trier')}
        description={current
          ? t('{0} en attente. Gardez celles qui valent une candidature, écartez les autres.', pluralize(queue.length, 'offre'))
          : t('Décidez en quelques secondes de chaque offre reçue.')}
        actions={
          <>
            <WeeklyGoal done={triagedThisWeek} goal={weeklyTriageGoal} />
            {lastDecision && (
              <Button variant="ghost" onClick={undo} className="max-w-64">
                <Undo2 /> <span className="truncate">{t('Annuler pour {0}', lastDecision.company)}</span> <Kbd>Z</Kbd>
              </Button>
            )}
            <Select value={order} onChange={(e) => setOrder(e.target.value as TriageOrder)} className="w-auto" aria-label={t('Ordre')}>
              <option value="interest">{t('Mieux notées d’abord')}</option>
              <option value="recent">{t('Plus récentes d’abord')}</option>
            </Select>
          </>
        }
      />
      <SessionProgress decided={decided} waiting={queue.length} />
      {current ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0" data-tour="triage">
            <div className="relative">
              <OfferCard key={current.id} app={current} onEdit={() => sheet.open(current.id)} onRate={rate} className="animate-card-in" />
              {leaving && (
                <OfferCard
                  key={leaving.key} ghost app={leaving.app} onEdit={() => undefined} onRate={() => undefined}
                  className="pointer-events-none absolute inset-0 overflow-hidden animate-card-out"
                  style={OUT[leaving.direction]}
                  onAnimationEnd={() => setLeaving(null)}
                />
              )}
            </div>
            <DecisionBar choices={choices} onChoice={onChoice} />
            <ShortcutHelp />
          </div>
          <Upcoming apps={queue.slice(1, 1 + UPCOMING)} onOpen={sheet.open} />
        </div>
      ) : (
        <AllSorted decided={decided} />
      )}
    </div>
  );
}

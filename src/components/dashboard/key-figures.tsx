import { ArrowRight, Briefcase, Flame, Inbox, MessageSquareReply, Send, Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { activePause, pausedWeek } from '@shared/pause';
import { todayISO } from '@shared/dates';
import type { Pause } from '@shared/schema';
import type { DashboardStats, WeeklyPoint } from '@shared/stats';
import { cn } from '@/lib/cn';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { buttonClasses } from '../ui/button';
import { Card } from '../ui/card';

/** La semaine en cours ne compte que si l'objectif est déjà atteint. */
function goalStreak(weekly: readonly WeeklyPoint[], goal: number, pauses: readonly Pause[]): number {
  if (goal <= 0) return 0;
  let streak = 0;
  for (const [age, week] of [...weekly].reverse().entries()) {
    if (week.count >= goal) streak += 1;
    // Une semaine de pause ne casse pas la série.
    else if (age > 0 && !pausedWeek(pauses, week.weekStart)) break;
  }
  return streak;
}

interface FigureProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
}

function Figure({ icon, label, value, badge, children }: FigureProps) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center gap-2 text-sm text-muted [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        <span className="min-w-0 leading-tight">{label}</span>
        {badge}
      </div>
      <p className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-fg tabular-nums">{value}</p>
      <div className="mt-2 text-xs text-muted">{children}</div>
    </div>
  );
}

interface GoalProps {
  icon: ReactNode;
  label: string;
  weekly: readonly WeeklyPoint[];
  goal: number;
  pauses: readonly Pause[];
  noun: [string, string];
  footer?: ReactNode;
}

function Goal({ icon, label, weekly, goal: weeklyGoal, pauses, noun, footer }: GoalProps) {
  const paused = activePause(pauses, todayISO()) !== null;
  const goal = paused ? 0 : weeklyGoal;
  const done = weekly.at(-1)?.count ?? 0;
  const streak = goalStreak(weekly, goal, pauses);
  const reached = goal > 0 && done >= goal;
  const badge = streak > 1 && (
    <span
      className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
      title={t('Objectif atteint {0} semaines d’affilée', streak)}
    >
      <Flame className="size-3" /> {t('{0} sem.', streak)}
    </span>
  );
  return (
    <Figure icon={icon} label={label} badge={badge} value={<>{done}{goal > 0 && <span className="text-lg font-normal text-muted"> / {goal}</span>}</>}>
      {goal > 0 && (
        <div
          className="mb-2 h-1.5 overflow-hidden rounded-full bg-accent/15"
          role="meter" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(done, goal)} aria-label={label}
        >
          <div className={cn('h-full rounded-full transition-[width] duration-500', reached ? 'bg-emerald-500' : 'bg-accent')} style={{ width: `${Math.min(done / goal, 1) * 100}%` }} />
        </div>
      )}
      {footer ?? (paused && weeklyGoal > 0 ? t('Objectif en pause') : goal <= 0 ? null : reached ? t('Objectif atteint, bravo !') : t('Encore {0}.', pluralize(goal - done, noun[0], noun[1])))}
    </Figure>
  );
}

function Group({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 p-5" aria-label={title}>
      <div className="flex h-7 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {action}
      </div>
      <div className="grid grid-cols-2 gap-6">{children}</div>
    </section>
  );
}

interface KeyFiguresProps {
  stats: DashboardStats;
  sentGoal: number;
  triageGoal: number;
  pauses: readonly Pause[];
  inboxCount: number;
}

export function KeyFigures({ stats, sentGoal, triageGoal, pauses, inboxCount }: KeyFiguresProps) {
  const inboxLink = inboxCount > 0 && (
    <Link to="/tri" className="group inline-flex items-center gap-1 font-medium text-accent hover:underline">
      {t('{0} à trier', pluralize(inboxCount, 'offre'))}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
  const goalsLink = (
    <Link to="/parametres" className={buttonClasses('ghost', 'icon-sm')} title={t('Régler les objectifs')} aria-label={t('Régler les objectifs')}>
      <Settings2 />
    </Link>
  );
  const statsLink = (
    <Link to="/statistiques" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
      {t('Statistiques')} <ArrowRight className="size-3.5" />
    </Link>
  );

  return (
    <Card className="grid grid-cols-1 divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
      <Group title={t('Cette semaine')} action={goalsLink}>
        <Goal icon={<Send />} label={t('Candidatures envoyées')} weekly={stats.weekly} goal={sentGoal} pauses={pauses} noun={['candidature', 'candidatures']} />
        <Goal
          icon={<Inbox />} label={t('Offres triées')} weekly={stats.triageWeekly} goal={triageGoal} pauses={pauses} noun={[t('offre à trier'), t('offres à trier')]}
          footer={inboxLink || undefined}
        />
      </Group>
      <Group title={t('Depuis le début')} action={statsLink}>
        <Figure icon={<Briefcase />} label={t('En cours')} value={stats.active}>
          {t('dont {0} en entretien', stats.byPhase.interview)}
        </Figure>
        <Figure icon={<MessageSquareReply />} label={t('Taux de réponse')} value={formatPercent(stats.responseRate)}>
          {stats.avgResponseDays === null
            ? t('sur {0}', pluralize(stats.sent, 'envoi'))
            : t('sur {0} · {1} j d’attente en moyenne', pluralize(stats.sent, 'envoi'), formatNumber(stats.avgResponseDays))}
        </Figure>
      </Group>
    </Card>
  );
}

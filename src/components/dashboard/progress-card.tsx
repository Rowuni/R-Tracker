import { Check } from 'lucide-react';
import { useState } from 'react';
import { XP, isUnlocked, nextAchievements, type Achievement, type AchievementId, type Progress, type XpSource } from '@shared/progress';
import { ACHIEVEMENT_GROUPS, ACHIEVEMENT_LABELS, XP_LABELS } from '@/lib/achievements';
import { cn } from '@/lib/cn';
import { formatDate, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import { SUGGESTED_COLUMNS } from '@/lib/labels';
import { usePipeline, useProgress } from '@/lib/queries';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Modal } from '../ui/dialog';

function Meter({ value, max, label, className }: { value: number; max: number; label: string; className: string }) {
  return (
    <div className={cn('overflow-hidden rounded-full bg-accent/15', className)} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

function NextAchievement({ achievement: { id, count, goal } }: { achievement: Achievement }) {
  const label = ACHIEVEMENT_LABELS[id];
  return (
    <li className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 text-fg">{label}</span>
        <span className="shrink-0 text-xs text-muted tabular-nums">{t('{0} sur {1}', count, goal)}</span>
      </div>
      <Meter value={count} max={goal} label={label} className="h-1.5" />
    </li>
  );
}

/** Sans colonne pour les propositions, comme au départ, ces succès ne s'obtiennent qu'en passant par une offre acceptée. */
const EASIER_WITH_OFFER_COLUMN: readonly AchievementId[] = ['offered-1', 'declined-1'];
const OFFER_COLUMN = SUGGESTED_COLUMNS.find((c) => c.phase === 'offer')?.label ?? '';

function achievementDetail({ id, goal, count, date }: Achievement, unlocked: boolean, offerColumn: boolean): string {
  if (unlocked) return date === null ? t('Obtenu') : t('Obtenu le {0}', formatDate(date));
  if (!offerColumn && EASIER_WITH_OFFER_COLUMN.includes(id)) return t('Plus simple avec une colonne « {0} »', OFFER_COLUMN);
  return goal === 1 ? t('À venir') : t('{0} sur {1}', count, goal);
}

function AchievementItem({ achievement }: { achievement: Achievement }) {
  const offerColumn = usePipeline().inPhase('offer').length > 0;
  const unlocked = isUnlocked(achievement);
  return (
    <li className={cn('rounded-lg px-3 py-2 text-sm ring-1 ring-inset', unlocked ? 'bg-emerald-500/12 text-fg ring-emerald-500/30' : 'text-muted ring-line')}>
      <span className="flex items-start gap-1.5 font-medium">
        {unlocked && <Check className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />}
        {ACHIEVEMENT_LABELS[achievement.id]}
      </span>
      <span className="block text-xs text-balance">{achievementDetail(achievement, unlocked, offerColumn)}</span>
    </li>
  );
}

function AllAchievements({ achievements }: { achievements: readonly Achievement[] }) {
  const byId = new Map(achievements.map((a) => [a.id, a]));
  return (
    <div className="space-y-5">
      {ACHIEVEMENT_GROUPS.map(({ label, ids }) => (
        <section key={label} aria-label={label}>
          <h3 className="mb-2 text-sm font-semibold text-fg">{label}</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ids.map((id) => {
              const achievement = byId.get(id);
              return achievement && <AchievementItem key={id} achievement={achievement} />;
            })}
          </ul>
        </section>
      ))}
      <section aria-label={t('Gagner de l’XP')} className="border-t border-line pt-4">
        <h3 className="mb-2 text-sm font-semibold text-fg">{t('Gagner de l’XP')}</h3>
        <dl className="gap-x-8 text-sm sm:columns-2">
          {(Object.keys(XP) as XpSource[]).map((source) => (
            <div key={source} className="flex break-inside-avoid justify-between gap-3 py-0.5">
              <dt className="text-muted">{XP_LABELS[source]}</dt>
              <dd className="shrink-0 font-medium text-fg tabular-nums">{t('{0} XP', XP[source])}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

function Content({ progress }: { progress: Progress }) {
  const [open, setOpen] = useState(false);
  const { xp, level, levelXp, levelSize, achievements } = progress;
  const next = nextAchievements(progress);
  const title = t('Niveau {0}', level);
  return (
    <Card className="mb-4 p-5" role="region" aria-label={t('Progression')}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">{title}</h2>
          <p className="text-sm text-muted tabular-nums">{t('{0} XP, encore {1} avant le niveau {2}', formatNumber(xp), formatNumber(levelSize - levelXp), level + 1)}</p>
        </div>
        <Button size="sm" className="shrink-0" onClick={() => setOpen(true)}>
          {t('Succès : {0} sur {1}', achievements.filter(isUnlocked).length, achievements.length)}
        </Button>
      </div>
      <Meter value={levelXp} max={levelSize} label={title} className="mt-3 h-2" />
      {next.length > 0 && (
        <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-3" aria-label={t('Prochains succès')}>
          {next.map((achievement) => <NextAchievement key={achievement.id} achievement={achievement} />)}
        </ul>
      )}
      <Modal open={open} onOpenChange={setOpen} title={t('Succès')} className="max-w-2xl">
        <AllAchievements achievements={achievements} />
      </Modal>
    </Card>
  );
}

/** Niveau, XP et succès : rien tant que l'option est désactivée. */
export function ProgressCard() {
  const progress = useProgress();
  return progress && <Content progress={progress} />;
}

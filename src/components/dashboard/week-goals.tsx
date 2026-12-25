import { Settings2 } from 'lucide-react';
import { Link } from 'react-router';
import { t } from '@/lib/i18n';
import { buttonClasses } from '../ui/button';
import { Meter } from '../ui/misc';

function Goal({ label, done, goal }: { label: string; done: number; goal: number }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg">{label}</span>
        <span className="text-muted tabular-nums"><strong className="text-lg font-semibold text-fg">{done}</strong> / {goal}</span>
      </div>
      <Meter label={label} value={done} max={goal} />
    </div>
  );
}

interface WeekGoalsProps {
  sent: number;
  sentGoal: number;
  triaged: number;
  triageGoal: number;
}

/** Un objectif désactivé (0) n'est pas affiché. */
export function WeekGoals({ sent, sentGoal, triaged, triageGoal }: WeekGoalsProps) {
  if (sentGoal <= 0 && triageGoal <= 0) return null;
  return (
    <section aria-labelledby="week-title">
      <div className="mb-2 flex items-center gap-1">
        <h2 id="week-title" className="text-sm font-semibold text-fg">{t('Cette semaine')}</h2>
        <Link to="/parametres#suivi" className={buttonClasses('ghost', 'icon-sm')} title={t('Régler les objectifs')} aria-label={t('Régler les objectifs')}>
          <Settings2 />
        </Link>
      </div>
      <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {sentGoal > 0 && <Goal label={t('Candidatures envoyées')} done={sent} goal={sentGoal} />}
        {triageGoal > 0 && <Goal label={t('Offres triées')} done={triaged} goal={triageGoal} />}
      </div>
    </section>
  );
}

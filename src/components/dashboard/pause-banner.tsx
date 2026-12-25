import { Coffee, Play } from 'lucide-react';
import { todayISO } from '@shared/dates';
import type { Pipeline } from '@shared/pipeline';
import type { Application } from '@shared/schema';
import { usePause } from '@/hooks/use-pause';
import { formatDate, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';

/** Les dates limites ne s'arrêtent pas : elles sont dites une fois, ici, plutôt que rappelées. */
export function PauseBanner({ applications, pipeline }: { applications: readonly Application[]; pipeline: Pipeline }) {
  const { current, saving, resume } = usePause();
  if (!current) return null;
  const today = todayISO();
  const closing = applications.filter((a) =>
    a.deadline !== null && a.deadline >= today && a.deadline < current.resumeOn && pipeline.phaseOf(a.status) === 'prospect').length;
  return (
    <section role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-accent/8 px-5 py-3 ring-1 ring-accent/25">
      <Coffee className="size-4 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-[1_1_16rem] text-sm text-fg">
        <span className="font-medium">{t('En pause jusqu’au {0}', formatDate(current.resumeOn))}</span>
        {closing > 0 && <span className="text-muted"> · {t('{0} avant votre retour', pluralize(closing, 'date limite', 'dates limites'))}</span>}
      </p>
      <Button size="sm" onClick={resume} disabled={saving}><Play /> {t('Reprendre maintenant')}</Button>
    </section>
  );
}

import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { Pipeline } from '@shared/pipeline';
import type { DashboardStats } from '@shared/stats';
import { share } from '@/lib/chart';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { toneStyle } from '@/lib/status-style';
import { Card, CardBody, CardHeader } from '../ui/card';

function MoreLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline">
      {label} <ArrowRight className="size-3.5" />
    </Link>
  );
}

/** De l'envoi à l'offre : chaque étape et la part des candidatures envoyées qui l'atteint. */
export function JourneyCard({ stats }: { stats: DashboardStats }) {
  const steps = [
    { key: 'sent', label: t('Envoyées'), value: stats.sent },
    { key: 'responded', label: t('Réponses'), value: stats.responded },
    { key: 'interviews', label: t('Entretiens'), value: stats.interviews },
    { key: 'offers', label: t('Offres'), value: stats.offers },
  ];
  return (
    <Card className="flex flex-col">
      <CardHeader title={t('De l’envoi à l’offre')} action={<MoreLink to="/statistiques" label={t('Détails')} />} />
      <CardBody className="flex flex-1 flex-col justify-around gap-4">
        <ol className="space-y-4" aria-label={t('Entonnoir de conversion')}>
          {steps.map((step) => {
            const part = share(step.value, stats.sent);
            return (
              <li key={step.key}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-fg">{step.label}</span>
                  <span className="tabular-nums">
                    <strong className="font-semibold text-fg">{step.value}</strong>
                    {step.key !== 'sent' && <span className="ml-1.5 text-xs text-muted">{part} %</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-accent/10" aria-hidden>
                  <div className="h-full rounded-full bg-accent" style={{ width: `${part}%`, minWidth: step.value > 0 ? 4 : 0 }} />
                </div>
              </li>
            );
          })}
        </ol>
      </CardBody>
    </Card>
  );
}

/** Toutes les candidatures sur une barre, une couleur par colonne, comme dans le pipeline. */
export function ColumnsCard({ stats, pipeline, className }: { stats: DashboardStats; pipeline: Pipeline; className?: string }) {
  const columns = stats.byColumn.filter((c) => c.count > 0).map((c) => ({ ...c, column: pipeline.get(c.id) }));
  return (
    <Card className={className}>
      <CardHeader
        title={t('Par colonne')}
        description={t('{0} au total', pluralize(stats.total, 'candidature'))}
        action={<MoreLink to="/pipeline" label={t('Ouvrir le pipeline')} />}
      />
      <CardBody>
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {columns.map(({ id, count, column }) => (
            <div key={id} className={cn('h-full', toneStyle(column.tone).dot)} style={{ flexGrow: count }} title={`${column.label} : ${count}`} />
          ))}
        </div>
        <ul className="mt-4 gap-x-8 sm:columns-2" aria-label={t('Répartition par colonne')}>
          {columns.map(({ id, count, column }) => (
            <li key={id} className="mb-2.5 flex break-inside-avoid items-center gap-2 text-sm">
              <span className={cn('size-2 shrink-0 rounded-full', toneStyle(column.tone).dot)} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-fg">{column.label}</span>
              <span className="font-semibold text-fg tabular-nums">{count}</span>
              <span className="w-10 text-right text-xs text-muted tabular-nums">{share(count, stats.total)} %</span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

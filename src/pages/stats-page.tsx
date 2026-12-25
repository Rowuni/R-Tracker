import { ChartColumn } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeInsights, UNKNOWN_SOURCE, type BreakdownRow, type FunnelKey, type FunnelStep, type Insights } from '@shared/insights';
import { usualDelay } from '@shared/silence';
import type { WorkMode } from '@shared/work';
import { BarList } from '@/components/dashboard/bar-list';
import { RecapButton } from '@/components/dashboard/recap-dialog';
import { StatTile } from '@/components/dashboard/stat-tile';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';
import { t, tl } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
import { useApplications, useEvents, usePipeline } from '@/lib/queries';

const MIN_SAMPLE = 3;

const FUNNEL_LABELS: Record<FunnelKey, string> = {
  sent: t('Envoyées'),
  responded: t('Réponses'),
  interviews: t('Entretiens'),
  offers: t('Propositions'),
  accepted: t('Acceptées'),
};

const BUCKET_LABELS: Record<string, string> = {
  week: t('Moins d’une semaine'),
  'two-weeks': t('1 à 2 semaines'),
  month: t('2 à 4 semaines'),
  'two-months': t('1 à 2 mois'),
  later: t('Plus de 2 mois'),
};

function days(value: number | null): string {
  return value === null ? '-' : t('{0} j', formatNumber(value));
}

function KeyFigures({ insights }: { insights: Insights }) {
  const [sent, responded, interviews, offers] = insights.funnel;
  const { responseTimes: times } = insights;
  return (
    <Card className="overflow-hidden">
      <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <StatTile
          label={t('Délai de réponse médian')} value={days(times.median)}
          detail={times.count === 0 ? t('Aucune réponse datée pour l’instant') : t('Moyenne {0}, sur {1}', days(times.mean), pluralize(times.count, 'réponse'))}
        />
        <StatTile label={t('Taux de réponse')} value={formatPercent(responded?.fromSent ?? null)} detail={t('{0} sur {1}', pluralize(responded?.count ?? 0, 'réponse'), pluralize(sent?.count ?? 0, 'envoi'))} />
        <StatTile label={t('Taux d’entretien')} value={formatPercent(interviews?.fromSent ?? null)} detail={pluralize(interviews?.count ?? 0, 'entretien obtenu', 'entretiens obtenus')} />
        <StatTile label={t('Propositions')} value={String(offers?.count ?? 0)} detail={t('{0} des envoyées', formatPercent(offers?.fromSent ?? null))} />
      </dl>
    </Card>
  );
}

function Funnel({ steps }: { steps: readonly FunnelStep[] }) {
  return (
    <figure aria-label={t('Entonnoir de conversion')}>
      <ol className="space-y-3">
        {steps.map((step) => (
          <li key={step.key} className="grid grid-cols-[minmax(6rem,8rem)_1fr] items-start gap-x-3">
            <span className="text-sm leading-6 text-fg">{FUNNEL_LABELS[step.key]}</span>
            <span className="min-w-0">
              <span className="flex h-6 items-center gap-2">
                <span className="h-2 rounded-r bg-accent" style={{ width: `calc((100% - 3rem) * ${step.fromSent ?? 0})`, minWidth: step.count > 0 ? 3 : 0 }} />
                <strong className="text-xs font-semibold text-fg tabular-nums">{step.count}</strong>
              </span>
              {step.fromPrevious !== null && (
                <span className="block text-xs text-muted">
                  {t('{0} de l’étape précédente', formatPercent(step.fromPrevious))}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

type Dimension = 'source' | 'tag' | 'workMode';

const DIMENSIONS: Record<Dimension, { option: string; header: string; rows: (i: Insights) => BreakdownRow[]; label: (key: string) => string }> = {
  source: { option: t('Sources'), header: t('Source'), rows: (i) => i.bySource, label: (key) => (key === '' ? tl(UNKNOWN_SOURCE) : key) },
  tag: { option: t('Étiquettes'), header: t('Étiquette'), rows: (i) => i.byTag, label: (key) => key },
  workMode: {
    option: t('Télétravail'), header: t('Mode de travail'), rows: (i) => i.byWorkMode,
    label: (key) => (key === '' ? t('Non précisé') : WORK_MODE_LABELS[key as WorkMode]),
  },
};

function Rate({ value, sample }: { value: number | null; sample: number }) {
  if (value === null || sample < MIN_SAMPLE) return <span className="block text-right text-muted">-</span>;
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-subtle sm:block" aria-hidden>
        <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span className="w-10 text-right tabular-nums">{formatPercent(value)}</span>
    </span>
  );
}

function BreakdownTable({ rows, dimension }: { rows: readonly BreakdownRow[]; dimension: Dimension }) {
  if (rows.length === 0) {
    return <p className="py-4 text-sm text-muted">{t('Renseignez ce champ sur vos candidatures pour comparer.')}</p>;
  }
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th scope="col" className="px-2 py-2 font-medium">{DIMENSIONS[dimension].header}</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">{t('Envoyées')}</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">{t('Taux de réponse')}</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">{t('Taux d’entretien')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="max-w-48 truncate px-2 py-2 text-left font-normal text-fg">{DIMENSIONS[dimension].label(row.key)}</th>
              <td className="px-2 py-2 text-right tabular-nums">{row.sent}</td>
              <td className="px-2 py-2"><Rate value={row.responseRate} sample={row.sent} /></td>
              <td className="px-2 py-2"><Rate value={row.interviewRate} sample={row.sent} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 px-2 text-xs text-muted">{t('Les taux s’affichent à partir de {0} candidatures envoyées.', MIN_SAMPLE)}</p>
    </div>
  );
}

function WhatWorks({ insights }: { insights: Insights }) {
  const [dimension, setDimension] = useState<Dimension>('source');
  return (
    <Card>
      <CardHeader
        title={t('Ce qui marche')}
        description={t('Taux de réponse et d’entretien selon d’où vient l’offre et ce qu’elle propose.')}
        action={
          <Segmented<Dimension>
            label={t('Comparer par')} value={dimension} onChange={setDimension}
            options={(Object.keys(DIMENSIONS) as Dimension[]).map((value) => ({ value, label: DIMENSIONS[value].option }))}
          />
        }
      />
      <CardBody><BreakdownTable rows={DIMENSIONS[dimension].rows(insights)} dimension={dimension} /></CardBody>
    </Card>
  );
}

export function StatsPage() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: events = [] } = useEvents();
  const pipeline = usePipeline();
  const usual = useMemo(() => usualDelay(apps, events, pipeline), [apps, events, pipeline]);
  const insights = useMemo(() => computeInsights(apps, events, pipeline), [apps, events, pipeline]);

  if (isLoading) return <PageLoader />;
  const sent = insights.funnel[0]?.count ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader title={t('Statistiques')} actions={sent > 0 && <RecapButton applications={apps} events={events} pipeline={pipeline} />} />
      {sent === 0 ? (
        <EmptyState icon={<ChartColumn />} title={t('Pas encore de statistiques')} description={t('Elles apparaissent dès votre première candidature envoyée.')} />
      ) : (
        <div className="space-y-4">
          <KeyFigures insights={insights} />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('De l’envoi à l’offre')} description={t('Chaque étape, et la part de l’étape précédente qui l’atteint.')} />
              <CardBody><Funnel steps={insights.funnel} /></CardBody>
            </Card>
            <Card>
              <CardHeader title={t('Délai de première réponse')} description={t('Entre l’envoi et la première réponse, refus compris.')} />
              <CardBody>
                {insights.responseTimes.count === 0
                  ? <p className="py-4 text-sm text-muted">{t('Les délais apparaîtront dès la première réponse.')}</p>
                  : <BarList caption={t('Délai de première réponse')} items={insights.responseTimes.buckets.map((b) => ({ key: b.key, label: BUCKET_LABELS[b.key] ?? b.key, value: b.count }))} />}
                {usual && <p className="mt-4 text-sm text-fg">{t('9 de vos réponses sur 10 sont arrivées en {0} jours au plus.', usual.days)}</p>}
              </CardBody>
            </Card>
          </div>
          <WhatWorks insights={insights} />
        </div>
      )}
    </div>
  );
}

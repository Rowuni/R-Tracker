import { ChartColumn } from 'lucide-react';
import { useMemo } from 'react';
import { computeInsights, UNKNOWN_SOURCE, type BreakdownRow, type FunnelKey, type FunnelStep, type Insights } from '@shared/insights';
import type { WorkMode } from '@shared/work';
import { BarList } from '@/components/dashboard/bar-list';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState, Page, PageHeader, PageLoader, Segmented } from '@/components/ui/misc';
import { useUrlChoice } from '@/hooks/use-url-state';
import { formatNumber, formatPercent } from '@/lib/format';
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

function Funnel({ steps }: { steps: readonly FunnelStep[] }) {
  return (
    <figure aria-label={t('Entonnoir de conversion')}>
      <ol className="space-y-3">
        {steps.map((step) => (
          <li key={step.key} className="grid grid-cols-[minmax(6rem,8rem)_minmax(0,1fr)_2rem_3rem] items-center gap-x-3 text-sm">
            <span className="text-fg">{FUNNEL_LABELS[step.key]}</span>
            <span className="h-2 bg-accent" style={{ width: `${(step.fromSent ?? 0) * 100}%`, minWidth: step.count > 0 ? 3 : 0 }} aria-hidden />
            <strong className="text-right font-semibold text-fg tabular-nums">{step.count}</strong>
            <span className="text-right text-muted tabular-nums" title={t('Part des candidatures envoyées')}>{step.key !== 'sent' && formatPercent(step.fromSent)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const DIMENSION_KEYS = ['source', 'tag', 'workMode'] as const;
type Dimension = (typeof DIMENSION_KEYS)[number];

const DIMENSIONS: Record<Dimension, { option: string; header: string; rows: (i: Insights) => BreakdownRow[]; label: (key: string) => string }> = {
  source: { option: t('Sources'), header: t('Source'), rows: (i) => i.bySource, label: (key) => (key === '' ? tl(UNKNOWN_SOURCE) : key) },
  tag: { option: t('Étiquettes'), header: t('Étiquette'), rows: (i) => i.byTag, label: (key) => key },
  workMode: {
    option: t('Télétravail'), header: t('Mode de travail'), rows: (i) => i.byWorkMode,
    label: (key) => (key === '' ? t('Non précisé') : WORK_MODE_LABELS[key as WorkMode]),
  },
};

function Rate({ value, sample }: { value: number | null; sample: number }) {
  if (value === null || sample < MIN_SAMPLE) return <span className="text-muted">-</span>;
  return formatPercent(value);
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
            <th scope="col" className="px-2 py-2 text-right font-medium">{t('Réponses')}</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">{t('Entretiens')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="max-w-28 truncate px-2 py-2 text-left font-normal text-fg sm:max-w-48">{DIMENSIONS[dimension].label(row.key)}</th>
              <td className="px-2 py-2 text-right tabular-nums">{row.sent}</td>
              <td className="px-2 py-2 text-right tabular-nums"><Rate value={row.responseRate} sample={row.sent} /></td>
              <td className="px-2 py-2 text-right tabular-nums"><Rate value={row.interviewRate} sample={row.sent} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Comparison({ insights }: { insights: Insights }) {
  const [dimension, setDimension] = useUrlChoice('par', DIMENSION_KEYS, 'source');
  const rows = DIMENSIONS[dimension].rows(insights);
  return (
    <Card>
      <CardHeader
        title={t('Taux de réponse et d’entretien')}
        hint={rows.some((row) => row.sent < MIN_SAMPLE) ? t('Les taux s’affichent à partir de {0} candidatures envoyées.', MIN_SAMPLE) : undefined}
        action={
          <Segmented<Dimension>
            label={t('Comparer par')} value={dimension} onChange={setDimension}
            options={DIMENSION_KEYS.map((value) => ({ value, label: DIMENSIONS[value].option }))}
          />
        }
      />
      <CardBody><BreakdownTable rows={rows} dimension={dimension} /></CardBody>
    </Card>
  );
}

export function StatsPage() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: events = [] } = useEvents();
  const pipeline = usePipeline();
  const insights = useMemo(() => computeInsights(apps, events, pipeline), [apps, events, pipeline]);

  if (isLoading) return <PageLoader />;
  const sent = insights.funnel[0]?.count ?? 0;
  const { median, count: answered, buckets } = insights.responseTimes;

  return (
    <Page>
      <PageHeader title={t('Statistiques')} />
      {sent === 0 ? (
        <EmptyState icon={<ChartColumn />} title={t('Pas encore de statistiques')} description={t('Elles apparaissent dès votre première candidature envoyée.')} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('Étapes atteintes')} />
              <CardBody><Funnel steps={insights.funnel} /></CardBody>
            </Card>
            <Card>
              <CardHeader
                title={t('Délai de première réponse')}
                action={median !== null && <span className="text-sm text-muted">{t('Médiane : {0} j', formatNumber(median))}</span>}
              />
              <CardBody>
                {answered === 0
                  ? <p className="text-sm text-muted">{t('Aucune réponse pour l’instant.')}</p>
                  : <BarList caption={t('Délai de première réponse')} items={buckets.map((b) => ({ key: b.key, label: BUCKET_LABELS[b.key] ?? b.key, value: b.count }))} />}
              </CardBody>
            </Card>
          </div>
          <Comparison insights={insights} />
        </div>
      )}
    </Page>
  );
}

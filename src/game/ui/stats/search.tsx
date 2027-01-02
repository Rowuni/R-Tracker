import { useMemo, useState } from 'react';
import { computeInsights, type BreakdownRow, type FunnelKey, type Insights } from '@shared/insights';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { BUCKET_LABELS, DIMENSIONS, DIMENSION_IDS, FUNNEL_LABELS, MIN_SAMPLE, type Dimension } from '@/lib/insight-labels';
import { useApplications, useEvents, usePipeline } from '@/lib/queries';
import type { IconId } from '../../core/bitmap';
import { Card } from '../dossier/card';
import { Bars, Figures } from './tiles';

const STEP_ICONS: Readonly<Record<FunnelKey, IconId>> = { sent: 'ready', responded: 'post', interviews: 'interview', offers: 'gift', accepted: 'hall' };
const inDays = (value: number | null): string => (value === null ? '-' : t('{0} j', formatNumber(value)));

/** Le suivi en chiffres, les mêmes que dans R-Tracker. */
export function SearchStats() {
  const { data: applications = [] } = useApplications();
  const { data: events = [] } = useEvents();
  const pipeline = usePipeline();
  const insights = useMemo(() => computeInsights(applications, events, pipeline), [applications, events, pipeline]);
  const { funnel: [sent, responded, interviews, offers], responseTimes: { median, mean, count } } = insights;
  if (sent.count === 0) return <p className="border-3 border-dashed border-(--g-line) p-6 text-center">{t('Vos chiffres apparaîtront dès la première candidature envoyée.')}</p>;
  return (
    <>
      <Figures figures={[
        { icon: 'ready', label: t('Envoyées'), value: String(sent.count), detail: t('{0} suivies en tout', applications.length) },
        { icon: 'post', label: t('Taux de réponse'), value: formatPercent(responded.fromSent), detail: pluralize(responded.count, 'réponse') },
        { icon: 'interview', label: t('Taux d’entretien'), value: formatPercent(interviews.fromSent), detail: pluralize(interviews.count, 'entretien obtenu', 'entretiens obtenus') },
        { icon: 'gift', label: t('Propositions'), value: String(offers.count), detail: t('{0} des envoyées', formatPercent(offers.fromSent)) },
        { icon: 'clock', label: t('Délai de réponse médian'), value: inDays(median), detail: count === 0 ? undefined : t('{0} en moyenne', inDays(mean)) },
      ]} />
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Card title={t('De l’envoi à l’offre')} icon="pipeline">
          <Bars label={t('De l’envoi à l’offre')} bars={insights.funnel.map(({ key, count: size, fromPrevious }) => ({
            key, size, icon: STEP_ICONS[key], label: FUNNEL_LABELS[key], value: String(size), detail: fromPrevious === null ? undefined : t('{0} de la précédente', formatPercent(fromPrevious)),
          }))} />
        </Card>
        <Card title={t('Délai de première réponse')} icon="calendar">
          {count === 0
            ? <p className="p-4 text-sm">{t('Les délais apparaîtront dès la première réponse.')}</p>
            : <Bars label={t('Délai de première réponse')} bars={insights.responseTimes.buckets.map(({ key, count: size }) => ({ key, size, label: BUCKET_LABELS[key] ?? key, value: String(size) }))} />}
        </Card>
      </div>
      <WhatWorks insights={insights} />
    </>
  );
}

function WhatWorks({ insights }: { insights: Insights }) {
  const [dimension, setDimension] = useState<Dimension>('source');
  const { header, rows, label } = DIMENSIONS[dimension];
  const list = rows(insights);
  return (
    <Card title={t('Ce qui marche')} icon="scales">
      <div className="p-3">
        <div role="group" aria-label={t('Comparer par')} className="flex flex-wrap gap-1.5">
          {DIMENSION_IDS.map((id) => <button key={id} type="button" aria-pressed={id === dimension} className={`g-btn g-btn-small ${id === dimension ? 'g-btn-main' : ''}`} onClick={() => setDimension(id)}>{DIMENSIONS[id].option}</button>)}
        </div>
        {list.length === 0 ? <p className="pt-3 text-sm">{t('Renseignez ce champ sur vos candidatures pour comparer.')}</p> : (
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-xs text-(--g-dim)">
              <tr>{[header, t('Envoyées'), t('Taux de réponse'), t('Taux d’entretien')].map((title, i) => <th key={title} scope="col" className={`px-2 py-1.5 font-semibold ${i > 0 ? 'text-right' : ''}`}>{title}</th>)}</tr>
            </thead>
            <tbody>{list.map((row) => <Row key={row.key} row={row} name={label(row.key)} />)}</tbody>
          </table>
        )}
        <p className="px-2 pt-2 text-xs text-(--g-dim)">{t('Les taux s’affichent à partir de {0} candidatures envoyées.', MIN_SAMPLE)}</p>
      </div>
    </Card>
  );
}

const Row = ({ row: { sent, responseRate, interviewRate }, name }: { row: BreakdownRow; name: string }) => (
  <tr className="border-t-2 border-(--g-line)">
    <th scope="row" className="max-w-56 truncate px-2 py-1.5 text-left font-semibold" title={name}>{name}</th>
    <td className="px-2 py-1.5 text-right tabular-nums">{sent}</td>
    {[responseRate, interviewRate].map((rate, i) => <td key={i} className="px-2 py-1.5 text-right tabular-nums">{sent < MIN_SAMPLE ? '-' : formatPercent(rate)}</td>)}
  </tr>
);

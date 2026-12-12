import { cn } from '@/lib/cn';
import { useState } from 'react';
import { addDays } from '@shared/dates';
import type { WeeklyPoint } from '@shared/stats';
import { niceMax } from '@/lib/chart';
import { formatDate, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';

interface WeeklyChartProps {
  data: readonly WeeklyPoint[];
  goal: number;
  /** Ce qui est compté : [singulier, pluriel]. */
  noun?: [string, string];
  caption?: string;
}

const HEIGHT = 168;

/** Libellé court d'axe : 07/09. */
function axisDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

function weekLabel(weekStart: string): string {
  return t('Semaine du {0} au {1}', formatDate(weekStart), formatDate(addDays(weekStart, 6)));
}

/** Histogramme hebdomadaire (une seule série) avec ligne d'objectif et infobulle au survol. */
export function WeeklyChart({ data, goal, noun = ['candidature', 'candidatures'], caption = t('Candidatures envoyées par semaine') }: WeeklyChartProps) {
  const count = (n: number) => pluralize(n, noun[0], noun[1]);
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(goal, ...data.map((d) => d.count)));
  const ticks = [max, max / 2, 0];
  const last = data.length - 1;
  const y = (v: number) => (v / max) * HEIGHT;

  return (
    <figure className="relative" aria-label={t('{0}, 12 dernières semaines', caption)}>
      <div className="flex gap-2">
        <div className="relative w-6 shrink-0 text-right text-xs text-muted tabular-nums" style={{ height: HEIGHT }} aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: HEIGHT - y(tick) }}>{tick}</span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height: HEIGHT }}>
          {ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 h-px bg-line" style={{ top: HEIGHT - y(tick) }} aria-hidden />
          ))}
          {goal > 0 && (
            <div className="absolute inset-x-0 z-10 flex items-center" style={{ top: HEIGHT - y(goal) }} aria-hidden>
              <div className="h-px flex-1 bg-accent/50" />
              <span className="ml-1 -translate-y-px rounded bg-surface px-1 text-xs font-medium text-muted">{t('objectif {0}', goal)}</span>
            </div>
          )}
          <div className="absolute inset-0 flex items-end">
            {data.map((point, i) => (
              <button
                key={point.weekStart}
                type="button"
                className="group relative flex h-full flex-1 items-end justify-center px-px focus:outline-none"
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${weekLabel(point.weekStart)} : ${count(point.count)}`}
              >
                {i === last && point.count > 0 && (
                  <span className="absolute text-xs font-semibold text-fg tabular-nums" style={{ bottom: y(point.count) + 4 }}>
                    {point.count}
                  </span>
                )}
                <span
                  className={cn(
                    'w-full max-w-6 rounded-t transition-opacity',
                    i === last ? 'bg-accent' : 'bg-accent/70',
                    hover !== null && hover !== i && 'opacity-50',
                    'group-focus-visible:ring-2 group-focus-visible:ring-accent group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-surface',
                  )}
                  style={{ height: point.count > 0 ? Math.max(y(point.count), 3) : 0 }}
                />
                {hover === i && (
                  <span
                    className={cn(
                      'pointer-events-none absolute z-20 w-max rounded-lg bg-fg px-2.5 py-1.5 text-left text-xs text-canvas shadow-lg',
                      i > last / 2 ? 'right-0' : 'left-0',
                    )}
                    style={{ bottom: Math.min(y(point.count) + 22, HEIGHT - 8) }}
                  >
                    <strong className="block text-sm">{count(point.count)}</strong>
                    <span className="opacity-75">{weekLabel(point.weekStart)}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex pl-8 text-xs text-muted tabular-nums" aria-hidden>
        {data.map((point, i) => (
          <span key={point.weekStart} className="flex-1 overflow-visible text-center whitespace-nowrap">
            {i % 3 === last % 3 ? axisDate(point.weekStart) : ''}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead><tr><th>{t('Semaine')}</th><th>{t('Nombre')}</th></tr></thead>
        <tbody>
          {data.map((p) => <tr key={p.weekStart}><td>{weekLabel(p.weekStart)}</td><td>{p.count}</td></tr>)}
        </tbody>
      </table>
    </figure>
  );
}

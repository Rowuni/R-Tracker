import { CalendarClock } from 'lucide-react';
import { WEEK_DAYS, type ScheduleConfig } from '@shared/schedule';
import { cn } from '@/lib/cn';
import { HOURS, formatDateTime, formatHour } from '@/lib/format';
import { LOCALE, t } from '@/lib/i18n';
import { useSchedule, useUpdateSchedule } from '@/lib/queries';
import { Select } from '../ui/field';
import { Switch } from '../ui/misc';

/** Le 4 janvier 2026 est un dimanche. */
const dayName = (day: number, style: 'short' | 'long'): string =>
  new Intl.DateTimeFormat(LOCALE, { weekday: style }).format(new Date(2026, 0, 4 + day));

const hourLabel = (hour: number): string => formatHour(hour);

export function SchedulePanel() {
  const { data: schedule } = useSchedule();
  const update = useUpdateSchedule();
  if (!schedule) return null;

  const save = (patch: Partial<ScheduleConfig>) => update.mutate(patch);
  const toggleDay = (day: number) =>
    save({ days: schedule.days.includes(day) ? schedule.days.filter((d) => d !== day) : [...schedule.days, day] });

  return (
    <section className="mt-5 border-t border-line pt-5" aria-labelledby="schedule-title">
      <Switch
        checked={schedule.enabled}
        onChange={(enabled) => save({ enabled })}
        label={<span id="schedule-title" className="inline-flex items-center gap-2"><CalendarClock className="size-4 text-muted" /> {t('Recherche automatique')}</span>}
        description={t('Claude Code cherche seul aux jours choisis, puis une notification annonce les nouvelles offres à trier.')}
      />
      {schedule.enabled && (
        <div className="mt-4 space-y-3">
          <p role="note" className="rounded-lg bg-subtle p-3 text-xs text-muted ring-1 ring-line">
            {t('Sans surveillance, le risque est plus grand : l’agent lit des pages écrites par des inconnus et connaît votre profil. Une page piégée pourrait le lui faire divulguer. N’y écrivez rien de confidentiel.')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label={t('Jours')} className="flex flex-wrap gap-1">
              {WEEK_DAYS.map((day) => {
                const on = schedule.days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    aria-label={dayName(day, 'long')}
                    onClick={() => toggleDay(day)}
                    className={cn(
                      'h-8 min-w-10 rounded-lg px-2 text-xs font-medium capitalize ring-1 ring-inset transition-colors',
                      on ? 'bg-accent text-accent-fg ring-accent' : 'bg-surface text-muted ring-line hover:text-fg',
                    )}
                  >
                    {dayName(day, 'short').replace('.', '')}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-sm text-muted">
              {t('à')}
              <Select className="w-24" value={schedule.hour} onChange={(e) => save({ hour: Number(e.target.value) })} aria-label={t('Heure')}>
                {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </Select>
            </label>
          </div>
          <p className="text-xs text-muted">
            {schedule.nextRunAt
              ? t('Prochaine recherche : {0}.', formatDateTime(schedule.nextRunAt))
              : t('Choisissez au moins un jour.')}{' '}
            {t('R-Tracker doit être lancé à ce moment-là ; un créneau manqué est rattrapé au démarrage suivant.')}
          </p>
          {schedule.lastRunAt && <p className="text-xs text-muted">{t('Dernière recherche automatique : {0}.', formatDateTime(schedule.lastRunAt))}</p>}
        </div>
      )}
    </section>
  );
}

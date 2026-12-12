import { cn } from '@/lib/cn';
import { CalendarPlus, Trash2 } from 'lucide-react';
import { toLocalISODateTime } from '@shared/dates';
import type { Application, ApplicationEvent } from '@shared/schema';
import { CALENDAR_TYPES, downloadCalendar } from '@/lib/calendar';
import { formatDate, formatTime } from '@/lib/format';
import { useDeleteEvent } from '@/lib/queries';
import { useConfirm } from '../ui/confirm';
import { EventIcon } from './event-icon';
import { eventTitle } from '@/lib/labels';
import { t } from '@/lib/i18n';

const SYSTEM_TYPES = new Set(['created', 'status_change']);

interface TimelineProps {
  events: readonly ApplicationEvent[];
  /** Candidature concernée : permet d'exporter ses entretiens vers un agenda. */
  application: Pick<Application, 'company' | 'position' | 'url' | 'contactName'>;
}

export function Timeline({ events, application }: TimelineProps) {
  const deleteEvent = useDeleteEvent();
  const confirm = useConfirm();
  const now = toLocalISODateTime(new Date());

  const onDelete = async (event: ApplicationEvent) => {
    const ok = await confirm({ title: t('Supprimer cet événement ?'), description: eventTitle(event.title), confirmLabel: t('Supprimer'), danger: true });
    if (ok) deleteEvent.mutate(event.id);
  };

  const addToCalendar = (event: ApplicationEvent) => {
    downloadCalendar(
      [{ event, company: application.company, position: application.position, url: application.url, contact: application.contactName }],
      `${event.title}-${application.company}`,
    );
  };

  if (events.length === 0) return <p className="py-6 text-center text-sm text-muted">{t('Aucun événement pour l’instant.')}</p>;

  return (
    <ol className="relative space-y-1">
      {events.map((event, i) => {
        const upcoming = event.date > now && !SYSTEM_TYPES.has(event.type);
        const time = formatTime(event.date);
        return (
          <li key={event.id} className="group relative flex gap-3 rounded-lg p-2 transition hover:bg-subtle/60">
            {i < events.length - 1 && <span className="absolute top-10 bottom-[-6px] left-[1.4rem] w-px bg-line" aria-hidden />}
            <EventIcon type={event.type} />
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <p className={cn('text-sm text-fg', SYSTEM_TYPES.has(event.type) ? 'font-normal' : 'font-medium')}>
                  {eventTitle(event.title)}
                </p>
                {upcoming && (
                  <span className="rounded-full bg-violet-500/10 px-1.5 py-px text-[10px] font-semibold text-violet-600 uppercase dark:text-violet-300">
                    {t('À venir')}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">
                {formatDate(event.date)}
                {time && ` · ${time}`}
              </p>
              {event.description && (
                <p className="mt-1.5 text-sm whitespace-pre-wrap text-fg/80">{event.description}</p>
              )}
            </div>
            {upcoming && CALENDAR_TYPES.has(event.type) && (
              <button
                type="button"
                onClick={() => addToCalendar(event)}
                className="h-fit rounded-md p-1.5 text-muted transition hover:bg-accent/10 hover:text-accent"
                aria-label={t('Ajouter à l’agenda')}
                title={t('Ajouter à l’agenda (.ics)')}
              >
                <CalendarPlus className="size-3.5" />
              </button>
            )}
            {!SYSTEM_TYPES.has(event.type) && (
              <button
                type="button"
                onClick={() => onDelete(event)}
                className="h-fit rounded-md p-1.5 text-muted opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-600 focus:opacity-100"
                aria-label={t('Supprimer l’événement')}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

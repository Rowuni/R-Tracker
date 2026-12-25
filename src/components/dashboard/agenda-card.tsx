import type { EventWithApplication } from '@shared/schema';
import { CalendarPlus, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { useSheetActions } from '@/hooks/use-sheet';
import { downloadCalendar } from '@/lib/calendar';
import { formatLongDate, formatTime } from '@/lib/format';
import { Button } from '../ui/button';
import { Card, CardHeader } from '../ui/card';
import { LimitedList } from './limited-list';
import { eventTitle } from '@/lib/labels';
import { LOCALE, t } from '@/lib/i18n';

const LISTED = 4;
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'short' });

/** Entretiens et appels à partir d'aujourd'hui, le plus proche d'abord. */
export function upcomingEvents(events: readonly EventWithApplication[], today: string): EventWithApplication[] {
  return events
    .filter((e) => (e.type === 'interview' || e.type === 'call') && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function UpcomingCard({ upcoming }: { upcoming: readonly EventWithApplication[] }) {
  const sheet = useSheetActions();
  const exportAll = () => {
    downloadCalendar(
      upcoming.map((event) => ({ event, company: event.company, position: event.position })),
      'entretiens-a-venir',
    );
    toast.success(t('Fichier agenda téléchargé'), { description: t('Ouvrez-le pour l’ajouter à Google Agenda, Outlook ou Calendrier.') });
  };

  return (
    <Card className="pb-3">
      <CardHeader
        title={t('Entretiens à venir')}
        action={
          <Button variant="ghost" size="icon-sm" onClick={exportAll} aria-label={t('Ajouter à l’agenda')} title={t('Télécharger un fichier .ics pour votre agenda')}>
            <CalendarPlus />
          </Button>
        }
      />
      <LimitedList
        className="px-3"
        items={upcoming}
        max={LISTED}
        render={(e) => {
          const [y, m, d] = e.date.slice(0, 10).split('-').map(Number);
          const time = formatTime(e.date);
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => sheet.open(e.applicationId)}
                className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-subtle"
                title={formatLongDate(e.date)}
              >
                <span className="flex w-10 shrink-0 flex-col items-center text-fg">
                  <span className="text-lg leading-none font-semibold tabular-nums">{d}</span>
                  <span className="mt-0.5 text-xs text-muted">{MONTH.format(new Date(y, m - 1, d))}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{e.company}</span>
                  <span className="flex gap-3 text-xs text-muted">
                    {time && <span className="shrink-0 tabular-nums">{time}</span>}
                    <span className="truncate">{eventTitle(e.title)}</span>
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          );
        }}
      />
    </Card>
  );
}

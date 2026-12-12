import { timestampToLocalDate, toLocalISODateTime } from '@shared/dates';
import type { EventWithApplication } from '@shared/schema';
import { CalendarPlus } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { useSheetActions } from '@/hooks/use-sheet';
import { downloadCalendar } from '@/lib/calendar';
import { formatLongDate, formatRelative, formatTime } from '@/lib/format';
import { EventIcon } from '../applications/event-icon';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { eventTitle } from '@/lib/labels';
import { LOCALE, t } from '@/lib/i18n';

const RECENT = 5;
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'short' });

export function UpcomingCard({ events }: { events: readonly EventWithApplication[] }) {
  const sheet = useSheetActions();
  const all = useMemo(() => {
    const today = toLocalISODateTime(new Date()).slice(0, 10);
    return events
      .filter((e) => (e.type === 'interview' || e.type === 'call') && e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events]);
  const upcoming = all.slice(0, 4);

  const exportAll = () => {
    downloadCalendar(
      all.map((event) => ({ event, company: event.company, position: event.position })),
      'entretiens-a-venir',
    );
    toast.success(t('Fichier agenda téléchargé'), { description: t('Ouvrez-le pour l’ajouter à Google Agenda, Outlook ou Calendrier.') });
  };

  return (
    <Card>
      <CardHeader
        title={t('Entretiens à venir')}
        action={
          all.length > 0 && (
            <Button variant="ghost" size="sm" onClick={exportAll} title={t('Télécharger un fichier .ics pour votre agenda')}>
              <CalendarPlus /> {t('Ajouter à l’agenda')}
            </Button>
          )
        }
      />
      <CardBody>
        {upcoming.length === 0 ? (
          <p className="py-4 text-sm text-muted">
            {t('Aucun entretien planifié. Ajoutez-en depuis l’onglet « Suivi » d’une candidature.')}
          </p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((e) => {
              const [y, m, d] = e.date.slice(0, 10).split('-').map(Number);
              const time = formatTime(e.date);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => sheet.open(e.applicationId)}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-subtle"
                    title={formatLongDate(e.date)}
                  >
                    <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-accent/10 py-1 text-accent">
                      <span className="text-xs font-medium">{MONTH.format(new Date(y, m - 1, d))}</span>
                      <span className="text-lg leading-none font-semibold">{d}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-fg">{e.company}</span>
                      <span className="block truncate text-xs text-muted">
                        {eventTitle(e.title)}{time && ` · ${time}`} · {formatRelative(e.date)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

export function RecentActivityCard({ events }: { events: readonly EventWithApplication[] }) {
  const sheet = useSheetActions();
  const recent = useMemo(() => events.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, RECENT), [events]);

  return (
    <Card>
      <CardHeader title={t('Activité récente')} />
      <CardBody>
        {recent.length === 0 ? (
          <p className="py-4 text-sm text-muted">{t('L’historique de vos actions apparaîtra ici.')}</p>
        ) : (
          <ul className="space-y-1">
            {recent.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => sheet.open(e.applicationId)}
                  className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition hover:bg-subtle"
                >
                  <EventIcon type={e.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-fg">
                      <span className="font-medium">{e.company}</span> · {eventTitle(e.title)}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{formatRelative(timestampToLocalDate(e.createdAt))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

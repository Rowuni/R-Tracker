import type { Application, ApplicationEvent } from '@shared/schema';
import { formatDate, formatRelative } from '@/lib/format';
import { t } from '@/lib/i18n';
import { eventTitle } from '@/lib/labels';
import type { IconId } from '../../core/bitmap';
import { PixelIcon } from '../pixels';
import { Card } from './card';

const EVENT_ICONS: Readonly<Record<ApplicationEvent['type'], IconId>> = {
  created: 'folder', status_change: 'pipeline', interview: 'interview', follow_up: 'post', call: 'bell', email: 'post', note: 'pencil', other: 'about',
};

/** Événements montrés ; toute la suite est dans la fiche complète. */
const SHOWN = 7;

interface Step {
  id: string;
  icon: IconId;
  title: string;
  date: string;
}

/** `events` : du plus récent au plus ancien. */
export function History({ app, events }: { app: Application; events: readonly ApplicationEvent[] }) {
  const steps: readonly Step[] = [
    ...events.filter((e) => e.type !== 'created').slice(0, SHOWN).map(({ id, type, title, date }) => ({ id, icon: EVENT_ICONS[type], title: eventTitle(title), date })),
    { id: 'created', icon: 'folder', title: t('Ajoutée à votre suivi'), date: app.createdAt },
  ];
  return (
    <Card title={t('Historique')} icon="clock" className="flex-1">
      <ol className="space-y-3 p-3">
        {steps.map(({ id, icon, title, date }) => (
          <li key={id} className="flex items-start gap-2.5">
            <PixelIcon id={icon} className="mt-0.5 size-6 shrink-0" />
            <div className="min-w-0 text-sm leading-snug"><p className="font-semibold wrap-break-word">{title}</p><p className="text-xs text-(--g-dim)" title={formatDate(date)}>{formatRelative(date)}</p></div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

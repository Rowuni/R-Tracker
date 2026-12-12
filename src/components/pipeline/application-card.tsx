import { memo } from 'react';
import { cn } from '@/lib/cn';
import { BellRing, CalendarDays, Laptop, MapPin } from 'lucide-react';
import type { Application } from '@shared/schema';
import type { Reminder } from '@shared/rules';
import { formatDue, formatRelative } from '@/lib/format';
import { OfferLink } from '../applications/offer-link';
import { Stars } from '../ui/stars';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
interface ApplicationCardProps {
  app: Application;
  reminder?: Reminder;
  dragging?: boolean;
  overlay?: boolean;
}

function reminderLabel(reminder: Reminder): string {
  if (reminder.kind === 'follow_up') return t('À relancer');
  if (reminder.kind === 'deadline') return t('Date limite');
  return reminder.reason;
}

/** Mémoïsée : un pipeline compte souvent des centaines de cartes. */
export const ApplicationCard = memo(function ApplicationCard({ app, reminder, dragging, overlay }: ApplicationCardProps) {
  const due = reminder && reminder.overdueDays >= 0;
  return (
    <div
      data-tour="card"
      data-app={app.id}
      className={cn(
        'group rounded-xl bg-surface p-3 text-left ring-1 ring-line transition',
        overlay ? 'rotate-2 shadow-2xl ring-accent/40' : 'hover:ring-muted/50',
        dragging && 'opacity-40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{app.company}</p>
          {app.position && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{app.position}</p>}
        </div>
        <Stars value={app.interest} size="xs" className="mt-0.5 shrink-0" />
      </div>

      {app.url && <OfferLink url={app.url} className="mt-1.5 -ml-1.5 max-w-full" />}

      {(app.location || app.workMode || app.appliedAt) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {app.location && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{app.location}</span>
            </span>
          )}
          {app.workMode && (
            <span className="inline-flex items-center gap-1" title={t('Mode de travail')}>
              <Laptop className="size-3 shrink-0" />
              {WORK_MODE_LABELS[app.workMode]}
            </span>
          )}
          {app.appliedAt && (
            <span className="inline-flex items-center gap-1" title={t('Candidature : {0}', app.appliedAt)}>
              <CalendarDays className="size-3" /> {formatRelative(app.appliedAt)}
            </span>
          )}
        </div>
      )}

      {app.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {app.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">{tag}</span>
          ))}
          {app.tags.length > 3 && <span className="text-xs text-muted">+{app.tags.length - 3}</span>}
        </div>
      )}

      {reminder && (
        <div
          className={cn(
            'mt-2.5 flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium',
            due ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-subtle text-muted',
          )}
        >
          <BellRing className="size-3 shrink-0" />
          <span className="truncate">
            {reminderLabel(reminder)} · {formatDue(reminder)}
          </span>
        </div>
      )}
    </div>
  );
});

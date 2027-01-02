import type { Application, ApplicationEvent } from '@shared/schema';
import { formatDate, formatTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
import type { IconId } from '../../core/bitmap';
import { PixelIcon } from '../pixels';

type Fact = readonly [icon: IconId, label: string, value: string];

/** Ce que l'on sait du poste ; rien pour ce qui n'est pas noté. */
function factsOf(app: Application, meeting: ApplicationEvent | undefined): readonly Fact[] {
  const day = (date: string | null) => (date ? formatDate(date) : '');
  const facts: readonly Fact[] = [
    ['interview', t('Entretien'), meeting ? [formatDate(meeting.date), formatTime(meeting.date)].filter(Boolean).join(', ') : ''],
    ['pin', t('Lieu'), [...new Set([app.location, app.workMode && WORK_MODE_LABELS[app.workMode]])].filter(Boolean).join(', ')],
    ['coin', t('Salaire'), app.salary],
    ['clock', t('Durée'), app.duration],
    ['calendar', t('Début'), day(app.startDate)],
    ['ready', t('Envoyée le'), day(app.appliedAt)],
    ['alert', t('Date limite'), day(app.deadline)],
    ['person', t('Contact'), app.contactName || app.contactEmail],
    ['browser', t('Source'), app.source],
  ];
  return facts.filter(([, , value]) => value !== '');
}

/** `meeting` : le prochain entretien. */
export function Facts({ app, meeting }: { app: Application; meeting: ApplicationEvent | undefined }) {
  const facts = factsOf(app, meeting);
  if (facts.length === 0) return <p className="border-3 border-dashed border-(--g-line) p-4 text-sm text-(--g-dim)">{t('Rien de noté pour l’instant. Le lieu, le salaire ou le contact s’ajoutent dans la fiche complète.')}</p>;
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
      {facts.map(([icon, label, value]) => (
        <div key={label} className="flex min-w-0 items-center gap-3 border-3 border-(--g-line) bg-white px-3 py-2.5">
          <PixelIcon id={icon} className="size-9 shrink-0" />
          <div className="min-w-0"><dt className="text-xs text-(--g-dim)">{label}</dt><dd className="leading-snug font-semibold wrap-break-word">{value}</dd></div>
        </div>
      ))}
    </dl>
  );
}

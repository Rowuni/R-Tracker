import type { ReactNode } from 'react';
import { toLocalISODateTime } from '@shared/dates';
import type { Application, ApplicationEvent } from '@shared/schema';
import { Stars } from '@/components/ui/stars';
import { useReminders } from '@/hooks/use-reminders';
import { cn } from '@/lib/cn';
import { formatDue } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useEvents, usePipeline, useUpdateApplication } from '@/lib/queries';
import type { Company } from '../../companies';
import { accentOf } from '../../models/industry-interiors';
import { PixelIcon } from '../pixels';
import { Actions, type ActionsProps } from './actions';
import { Crest, css, inkOn } from './crest';
import { Facts } from './facts';
import { History } from './history';
import { Notepad } from './notepad';
import { Track } from './track';

interface DossierProps extends ActionsProps {
  company: Company;
  notice?: string;
}

const NO_EVENTS: readonly ApplicationEvent[] = [];

/** Une candidature, telle que l'entreprise la range sur le bureau. */
export function Dossier({ app, company, notice, onApply, onSheet }: DossierProps) {
  const update = useUpdateApplication();
  const { data: all = NO_EVENTS } = useEvents();
  const events = all.filter((e) => e.applicationId === app.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const now = toLocalISODateTime(new Date());
  const meeting = events.filter((e) => e.type === 'interview' && e.date >= now).at(-1);
  const move = (status: string) => update.mutate({ id: app.id, patch: { status } });
  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Heading app={app} company={company}>
          <span className="shrink-0 border-3 border-(--g-ink) bg-white px-2 py-1 max-sm:hidden"><Stars value={app.interest} size="md" className="align-middle" /></span>
        </Heading>
        <div className="flex flex-1 flex-col gap-4 p-4 @xl:px-6">
          {notice && <p role="status" className="flex items-center gap-3 border-3 border-(--g-orange) bg-white p-3 text-sm"><PixelIcon id="folder" className="size-7 shrink-0" /> {notice}</p>}
          <Track app={app} events={events} />
          <div className="grid flex-1 gap-4 @2xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Reminder id={app.id} />
              <Facts app={app} meeting={meeting} />
              {app.tags.length > 0 && <ul aria-label={t('Étiquettes')} className="flex flex-wrap gap-1.5">{app.tags.map((tag) => <li key={tag} className="border-2 border-(--g-line) bg-(--g-soft) px-2 py-0.5 text-xs font-semibold">{tag}</li>)}</ul>}
              <Notepad app={app} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <StatusField status={app.status} onMove={move} />
              <History app={app} events={events} />
            </div>
          </div>
        </div>
      </div>
      <Actions app={app} busy={update.isPending} onMove={move} onApply={onApply} onSheet={onSheet} />
    </div>
  );
}

/** Bandeau aux couleurs de l'entreprise : son blason et le poste ; `children` : à droite. */
export function Heading({ app, company, children }: { app: Application; company: Company; children?: ReactNode }) {
  const accent = accentOf(company);
  return (
    <header className="flex shrink-0 items-center gap-4 border-b-4 border-(--g-ink) px-4 py-3 @xl:px-6" style={{ background: css(accent), color: css(inkOn(accent)) }}>
      <Crest company={company} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xl leading-tight font-bold">{app.company}</p>
        <h3 className="line-clamp-2 font-display text-[1.75rem] leading-tight font-bold">{app.position || t('Poste non précisé')}</h3>
      </div>
      {children}
    </header>
  );
}

/** La relance à faire, s'il y en a une. */
function Reminder({ id }: { id: string }) {
  const reminder = useReminders().byId.get(id);
  if (!reminder) return null;
  return (
    <p className="flex items-center gap-3 border-3 border-(--g-orange) bg-white px-3 py-2 text-sm">
      <PixelIcon id="bell" className="size-8 shrink-0" />
      <span className="min-w-0"><span className="block font-semibold">{reminder.reason}</span><span className={cn('text-(--g-dim)', reminder.overdueDays > 0 && 'font-semibold text-[#b3261e]')}>{formatDue(reminder)}</span></span>
    </p>
  );
}

function StatusField({ status, onMove }: { status: string; onMove: (status: string) => void }) {
  const pipeline = usePipeline();
  const visible = pipeline.isVisible(status);
  return (
    <label className="block text-sm font-bold">
      {t('Étape')}
      <select className="g-input mt-1 font-normal" value={visible ? status : ''} onChange={(e) => onMove(e.target.value)}>
        {!visible && <option value="" disabled>{pipeline.get(status).label}</option>}
        {pipeline.columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label>
  );
}

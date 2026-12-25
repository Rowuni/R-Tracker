import { Archive, Hourglass, ShieldQuestion, UserRound } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { cautionSignals } from '@shared/caution';
import { contactsAt } from '@shared/contacts';
import { todayISO } from '@shared/dates';
import type { Application, Contact, EventWithApplication } from '@shared/schema';
import { longSilence, usualDelay } from '@shared/silence';
import { t, tt } from '@/lib/i18n';
import { useApplications, useClassifyUnanswered, useContacts, useEvents, usePipeline, useSettings } from '@/lib/queries';
import { Button } from '../ui/button';

const NO_APPS: readonly Application[] = [];
const NO_EVENTS: readonly EventWithApplication[] = [];
const NO_CONTACTS: readonly Contact[] = [];
const ADVICE = 'https://www.francetravail.fr/candidat/soyez-vigilants/fausses-offres-d-emploi.html';

/** À afficher avant d'envoyer une candidature seulement : ensuite, l'offre a déjà été jugée. */
export function CautionNote({ application, className = '' }: { application: Application; className?: string }) {
  const { data: apps = NO_APPS } = useApplications();
  const { data: events = NO_EVENTS } = useEvents();
  const pipeline = usePipeline();
  const today = todayISO();
  const signals = useMemo(
    () => (pipeline.phaseOf(application.status) === 'prospect' ? cautionSignals(application, apps, events, today, pipeline) : []),
    [application, apps, events, today, pipeline],
  );
  if (signals.length === 0) return null;
  return (
    <section role="note" aria-label={t('À vérifier')} className={`rounded-xl bg-amber-500/10 p-3.5 ring-1 ring-amber-500/30 ${className}`}>
      <p className="flex items-center gap-2 text-sm font-medium text-fg">
        <ShieldQuestion className="size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden /> {t('À vérifier avant de postuler')}
      </p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-10 text-sm text-fg/90 marker:text-muted">
        {signals.map((s) => <li key={s.id}>{tt(s.text)}</li>)}
      </ul>
      {signals.some((s) => s.kind === 'scam') && (
        <a href={ADVICE} target="_blank" rel="noopener noreferrer" className="mt-2 ml-6 inline-block text-xs font-medium text-accent hover:underline">
          {t('Reconnaître une fausse offre (France Travail)')}
        </a>
      )}
    </section>
  );
}

function SilenceNote({ application }: { application: Application }) {
  const { data: apps = NO_APPS } = useApplications();
  const { data: events = NO_EVENTS } = useEvents();
  const { followUpDays } = useSettings();
  const pipeline = usePipeline();
  const classify = useClassifyUnanswered();
  const usual = useMemo(() => usualDelay(apps, events, pipeline), [apps, events, pipeline]);
  const waited = longSilence(application, events, usual, followUpDays, todayISO(), pipeline);
  if (usual === null || waited === null) return null;
  const move = () => classify.mutate([application.id], { onSuccess: ({ column }) => toast.success(`${application.company} → ${column.label}`) });
  return (
    <section role="note" aria-label={t('Attente')} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-subtle p-3.5 ring-1 ring-line">
      <Hourglass className="size-4 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0 flex-[1_1_16rem]">
        <p className="text-sm font-medium text-fg">{t('Vous pouvez tourner la page')}</p>
        <p className="mt-0.5 text-xs text-muted">
          {t('9 de vos réponses sur 10 sont arrivées en {0} jours au plus. Celle-ci attend depuis {1} jours.', usual.days, waited)}
        </p>
      </div>
      <Button size="sm" onClick={move} disabled={classify.isPending}><Archive /> {pipeline.noAnswer?.label ?? t('Sans réponse')}</Button>
    </section>
  );
}

function KnownHere({ application }: { application: Application }) {
  const { data: contacts = NO_CONTACTS } = useContacts();
  const known = contactsAt(application, contacts);
  if (known.length === 0) return null;
  return (
    <section aria-label={t('Vos contacts ici')} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
      <span className="text-xs font-medium text-muted">{t('Vos contacts ici')}</span>
      {known.map((c) => (
        <Link key={c.id} to={`/contacts?contact=${encodeURIComponent(c.id)}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 text-fg hover:text-accent">
          <UserRound className="size-3.5 shrink-0 text-muted" aria-hidden />
          <span className="truncate">{[c.name, c.role].filter(Boolean).join(' · ')}</span>
        </Link>
      ))}
    </section>
  );
}

export function ApplicationHints({ application }: { application: Application }) {
  return (
    <div className="mb-5 space-y-3 empty:hidden">
      <CautionNote application={application} />
      <SilenceNote application={application} />
      <KnownHere application={application} />
    </div>
  );
}

import { ArrowLeft, Download, TriangleAlert } from 'lucide-react';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { addDays, toLocalISODateTime, todayISO } from '@shared/dates';
import type { Application } from '@shared/schema';
import { buildSearchReport, periodProblem, searchReportDocument, type ReportPeriod } from '@shared/search-report';
import { cn } from '@/lib/cn';
import { downloadBlob } from '@/lib/download';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useEvents, usePipeline, useSearches } from '@/lib/queries';
import { searchLabel } from '../searches';
import { Button } from '../ui/button';
import { DateInput } from '../ui/date-input';
import { Field, Input } from '../ui/field';

const DEFAULT_DAYS = 90;

/** 1,7 Mo avec ses polices : chargée seulement à la création du PDF. */
const loadPdf = () => import('@/lib/report-pdf');

interface SearchReportFormProps {
  applications: readonly Application[];
  onBack?: () => void;
  onDone?: () => void;
}

/** Nom et identifiant ne sont pas enregistrés : ils ne servent qu'au document. */
export function SearchReportForm({ applications, onBack, onDone }: SearchReportFormProps) {
  const id = useId();
  const pipeline = usePipeline();
  const events = useEvents();
  const { data: searches } = useSearches();
  // Les dates par défaut suivent le jour : la page peut rester ouverte jusqu'au lendemain.
  const today = todayISO();
  const [chosen, setChosen] = useState<Partial<ReportPeriod>>({});
  const from = chosen.from ?? addDays(today, -DEFAULT_DAYS);
  const to = chosen.to ?? today;
  const period = useMemo(() => ({ from, to }), [from, to]);
  const [identity, setIdentity] = useState({ name: '', identifier: '' });
  const [creating, setCreating] = useState(false);

  const problem = periodProblem(period);
  const report = useMemo(
    () => (events.data && !problem ? buildSearchReport(applications, events.data, pipeline, period, toLocalISODateTime(new Date())) : null),
    [applications, events.data, pipeline, period, problem],
  );

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!events.data || !report || report.lines.length === 0 || creating) return;
    setCreating(true);
    try {
      const { pdfBlob } = await loadPdf();
      // Relu maintenant : un entretien prévu a pu avoir lieu depuis l'affichage.
      const current = buildSearchReport(applications, events.data, pipeline, period, toLocalISODateTime(new Date()));
      const blob = await pdfBlob((draw) => searchReportDocument(current, period, identity, todayISO(), draw));
      downloadBlob(blob, `releve-recherche-emploi_${period.from}_${period.to}.pdf`);
      toast.success(t('Relevé téléchargé'));
      onDone?.();
    } catch {
      toast.error(t('L’export a échoué. Rechargez la page et réessayez.'));
    } finally {
      setCreating(false);
    }
  };

  /** Ce qui empêche de créer le relevé. */
  const blocker = () => {
    if (problem === 'reversed') return t('La date de fin doit suivre la date de début.');
    if (problem === 'invalid') return t('Indiquez les deux dates.');
    if (events.isError) return t('L’historique n’a pas pu être lu. Rechargez la page et réessayez.');
    if (report?.lines.length === 0) return t('Aucune démarche datée sur cette période.');
    return null;
  };
  const blocked = blocker();

  const remarks = [
    report && report.undated > 0
      && t('Envoi sans date, absent du relevé : {0}. Ajoutez la date dans la fiche.', pluralize(report.undated, 'candidature')),
    report && report.closedUndated > 0
      && t('Refus ou abandon sans date d’envoi, absent du relevé : {0}. Si vous aviez postulé, ajoutez la date dans la fiche.', pluralize(report.closedUndated, 'candidature')),
    report && report.returned > 0
      && t('Fiche revenue en prospection, envoi absent du relevé : {0}.', pluralize(report.returned, 'candidature')),
    searches && searches.searches.length > 1
      && t('Seules les démarches de la recherche « {0} » figurent dans ce relevé.', searchLabel(searches.searches.find((s) => s.id === searches.active) ?? { name: '' })),
  ].filter((text) => typeof text === 'string');

  return (
    <form onSubmit={create} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Début de la période')} htmlFor={`${id}-from`}>
          <DateInput id={`${id}-from`} value={period.from} onChange={(value) => setChosen((p) => ({ ...p, from: value }))} />
        </Field>
        <Field label={t('Fin de la période')} htmlFor={`${id}-to`}>
          <DateInput id={`${id}-to`} value={period.to} onChange={(value) => setChosen((p) => ({ ...p, to: value }))} />
        </Field>
        <Field label={t('Nom et prénom')} note={t('facultatif')} htmlFor={`${id}-name`}>
          <Input id={`${id}-name`} value={identity.name} maxLength={100} autoComplete="off"
            onChange={(e) => setIdentity((i) => ({ ...i, name: e.target.value }))} />
        </Field>
        <Field label={t('Identifiant France Travail')} note={t('facultatif')} htmlFor={`${id}-identifier`}>
          <Input id={`${id}-identifier`} value={identity.identifier} maxLength={30} autoComplete="off"
            onChange={(e) => setIdentity((i) => ({ ...i, identifier: e.target.value }))} />
        </Field>
      </div>
      <div className={cn('text-sm', (blocked || remarks.length > 0) && 'rounded-xl bg-subtle p-3')}>
        {/* Toujours présent : un lecteur d'écran n'annonce que ce qui change dans un élément déjà là. */}
        <p role="status" className="font-medium text-fg">{blocked}</p>
        {remarks.map((text) => <p key={text} className="text-muted">{text}</p>)}
      </div>
      <div className="flex gap-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-800 ring-1 ring-rose-500/25 dark:text-rose-200">
        <TriangleAlert className="mt-px size-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
        <div>
          <p className="font-semibold">{t('Ce relevé ne suffit pas comme preuve.')}</p>
          <p>{t('Joignez vos e-mails de candidature, les réponses et les convocations. Vos notes et vos contacts ne figurent pas dans le relevé.')}</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        {onBack && <Button variant="ghost" onClick={onBack}><ArrowLeft /> {t('Retour')}</Button>}
        <Button type="submit" variant="primary" disabled={!report || report.lines.length === 0 || creating}>
          <Download /> {t('Télécharger le PDF')}
        </Button>
      </div>
    </form>
  );
}

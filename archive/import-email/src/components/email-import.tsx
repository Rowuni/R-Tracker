import { offerTitle } from '@shared/text';
import { FileUp, Mail, Sparkles } from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import { MAX_EMAIL_CHARS, analyzeEmail, parseEmail, type EmailAnalysis, type EmailKind } from '@shared/email';
import { PHASES, type Phase, type Pipeline } from '@shared/pipeline';
import { MANUAL_EVENT_TYPES, type Application, type ManualEventType } from '@shared/schema';
import { closeEmailImport, useEmailImportState } from '@/lib/dialogs';
import { LANG, t } from '@/lib/i18n';
import { EVENT_TYPE_LABELS } from '@/lib/labels';
import { useAddEvent, useApplications, usePipeline, useUpdateApplication } from '@/lib/queries';
import { decodeText } from '@/lib/text-decode';
import { Button } from './ui/button';
import { Modal } from './ui/dialog';
import { Field, Input, Select, Textarea } from './ui/field';

/* ---------------------------------- Fenêtre ---------------------------------- */

const KIND_LABELS: Record<EmailKind, string> = {
  rejection: t('Refus'),
  offer: t('Proposition'),
  test: t('Test ou étude de cas'),
  interview: t('Invitation à un entretien'),
  other: t('Message'),
};

/** Colonne où ranger la candidature, si l'e-mail la fait avancer. */
function suggestedColumn(analysis: EmailAnalysis, app: Application | undefined, pipeline: Pipeline): string | null {
  // Un entretien consigné fait déjà avancer la candidature (règle du serveur).
  if (!app || analysis.phase === null || analysis.kind === 'interview') return null;
  const target = pipeline.inPhase(analysis.phase)[0];
  const current: Phase = pipeline.phaseOf(app.status);
  if (!target || pipeline.groupOf(app.status) === 'closed') return null;
  if (analysis.phase !== 'rejected' && PHASES.indexOf(current) >= PHASES.indexOf(analysis.phase)) return null;
  return target.id;
}

interface Draft {
  applicationId: string;
  type: ManualEventType;
  day: string;
  time: string;
  title: string;
  description: string;
  move: boolean;
}

function draftFrom(analysis: EmailAnalysis, preset: string | null, apps: readonly Application[], pipeline: Pipeline): Draft {
  const applicationId = preset ?? analysis.applicationId ?? '';
  const app = apps.find((a) => a.id === applicationId);
  return {
    applicationId,
    type: analysis.eventType,
    day: analysis.date.slice(0, 10),
    time: analysis.date.slice(11, 16),
    title: analysis.title,
    description: analysis.description,
    move: suggestedColumn(analysis, app, pipeline) !== null,
  };
}

function ApplicationOptions({ apps, analysis }: { apps: readonly Application[]; analysis: EmailAnalysis }) {
  const rank = new Map(analysis.candidates.map((id, i) => [id, i]));
  const sorted = apps.toSorted((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.company.localeCompare(b.company));
  return (
    <>
      <option value="">{t('Choisir une candidature…')}</option>
      {sorted.map((a) => <option key={a.id} value={a.id}>{offerTitle(a)}</option>)}
    </>
  );
}

function PasteStep({ onAnalyze }: { onAnalyze: (raw: string) => void }) {
  const [raw, setRaw] = useState('');
  const [dragging, setDragging] = useState(false);
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    // Un e-mail avec de grosses pièces jointes : inutile de tout lire, le texte est au début.
    if (file.size > MAX_EMAIL_CHARS * 4) {
      toast.error(t('Fichier trop volumineux pour un e-mail : collez plutôt le texte du message.'));
      return;
    }
    const text = decodeText(await file.arrayBuffer());
    setRaw(text);
    onAnalyze(text);
  };
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); onAnalyze(raw); }} className="space-y-4">
      <Textarea
        value={raw} onChange={(e) => setRaw(e.target.value)} rows={10} autoFocus
        aria-label={t('E-mail reçu')}
        placeholder={t('Collez ici l’e-mail reçu, avec l’expéditeur et l’objet si possible… ou déposez un fichier .eml.')}
        className={dragging ? 'ring-2 ring-accent' : undefined}
        onDragOver={(e: DragEvent) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setDragging(false); void readFile(e.dataTransfer.files[0]); }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-accent hover:underline">
          <FileUp className="size-4" /> {t('Ouvrir un fichier .eml')}
          <input type="file" accept=".eml,.txt,message/rfc822,text/plain" className="sr-only"
            onChange={(e: ChangeEvent<HTMLInputElement>) => void readFile(e.target.files?.[0])} />
        </label>
        <Button type="submit" variant="primary" disabled={raw.trim() === ''}><Sparkles /> {t('Analyser')}</Button>
      </div>
      <p className="text-xs text-muted">{t('L’e-mail est lu sur votre ordinateur : il n’est envoyé nulle part.')}</p>
    </form>
  );
}

interface ReviewProps {
  analysis: EmailAnalysis;
  initial: Draft;
  onBack: () => void;
  onDone: () => void;
}

function ReviewStep({ analysis, initial, onBack, onDone }: ReviewProps) {
  const { data: apps = [] } = useApplications();
  const pipeline = usePipeline();
  const addEvent = useAddEvent();
  const update = useUpdateApplication();
  const [draft, setDraft] = useState(initial);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const app = apps.find((a) => a.id === draft.applicationId);
  const target = suggestedColumn(analysis, app, pipeline);
  const pending = addEvent.isPending || update.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!app) return;
    const date = draft.time ? `${draft.day}T${draft.time}` : draft.day;
    let added;
    try {
      added = await addEvent.mutateAsync({
        applicationId: app.id,
        input: { type: draft.type, date, title: draft.title.trim(), description: draft.description.trim() },
      });
    } catch {
      return; // message d'erreur déjà affiché pour toute mutation (voir main.tsx)
    }
    // L'e-mail est enregistré : un second envoi créerait un doublon, la fenêtre se ferme quoi qu'il arrive.
    let status = added.application.status;
    try {
      if (draft.move && target) status = (await update.mutateAsync({ id: app.id, patch: { status: target } })).status;
      toast.success(t('E-mail ajouté à l’historique de {0}', app.company), { description: t('Statut : {0}', pipeline.get(status).label) });
    } catch {
      // la raison s'affiche déjà dans un message d'erreur (voir main.tsx)
      toast.warning(t('E-mail ajouté à l’historique de {0}, mais le statut n’a pas pu être changé.', app.company));
    }
    onDone();
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <p className="inline-flex items-center gap-1.5 rounded-lg bg-accent/10 px-2.5 py-1 text-sm font-medium text-accent">
        <Mail className="size-4" /> {KIND_LABELS[analysis.kind]}
      </p>
      <Field label={t('Candidature')} htmlFor="mail-app" hint={analysis.applicationId === null ? t('Entreprise non reconnue : choisissez-la.') : undefined}>
        <Select id="mail-app" value={draft.applicationId} onChange={(e) => setDraft({ ...draft, applicationId: e.target.value, move: suggestedColumn(analysis, apps.find((a) => a.id === e.target.value), pipeline) !== null })}>
          <ApplicationOptions apps={apps} analysis={analysis} />
        </Select>
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={t('Type')} htmlFor="mail-type">
          <Select id="mail-type" value={draft.type} onChange={(e) => set('type', e.target.value as ManualEventType)}>
            {MANUAL_EVENT_TYPES.map((type) => <option key={type} value={type}>{EVENT_TYPE_LABELS[type]}</option>)}
          </Select>
        </Field>
        <Field label={draft.type === 'interview' ? t('Jour de l’entretien') : t('Date')} htmlFor="mail-day">
          <Input id="mail-day" type="date" required value={draft.day} onChange={(e) => set('day', e.target.value)} />
        </Field>
        <Field label={t('Heure')} htmlFor="mail-time">
          <Input id="mail-time" type="time" value={draft.time} onChange={(e) => set('time', e.target.value)} />
        </Field>
      </div>
      <Field label={t('Titre')} htmlFor="mail-title">
        <Input id="mail-title" value={draft.title} maxLength={200} onChange={(e) => set('title', e.target.value)} />
      </Field>
      <Field label={t('Contenu')} htmlFor="mail-body">
        <Textarea id="mail-body" rows={5} value={draft.description} maxLength={5000} onChange={(e) => set('description', e.target.value)} />
      </Field>
      {target && (
        <label className="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" checked={draft.move} onChange={(e) => set('move', e.target.checked)} className="size-4 accent-[var(--accent)]" />
          {t('Déplacer la candidature dans « {0} »', pipeline.get(target).label)}
        </label>
      )}
      {draft.type === 'interview' && app && pipeline.groupOf(app.status) !== 'closed' && pipeline.phaseOf(app.status) !== 'interview' && (
        <p className="text-xs text-muted">{t('La candidature passera dans « {0} ».', pipeline.first('interview').label)}</p>
      )}
      <div className="flex justify-between gap-2">
        <Button onClick={onBack}>{t('Autre e-mail')}</Button>
        <Button type="submit" variant="primary" disabled={!app || draft.day === '' || pending}>{t('Ajouter à l’historique')}</Button>
      </div>
    </form>
  );
}

export function EmailImportDialog() {
  const { open, applicationId } = useEmailImportState();
  const { data: apps = [] } = useApplications();
  const pipeline = usePipeline();
  // Le brouillon se calcule une fois par analyse : les données qui changent ensuite ne l'écrasent pas.
  const [review, setReview] = useState<{ analysis: EmailAnalysis; initial: Draft } | null>(null);
  const analyze = (raw: string) => {
    const analysis = analyzeEmail(parseEmail(raw), apps, todayISO(), LANG);
    setReview({ analysis, initial: draftFrom(analysis, applicationId, apps, pipeline) });
  };
  const close = () => {
    closeEmailImport();
    setReview(null);
  };

  return (
    <Modal
      open={open} onOpenChange={(next) => !next && close()} className="max-w-xl"
      title={t('Ajouter un e-mail reçu')}
      description={review ? t('Vérifiez ce qui a été reconnu, puis ajoutez-le à l’historique.') : t('Refus, invitation à un entretien, test : l’application reconnaît l’entreprise et la date.')}
    >
      {review
        ? <ReviewStep key={review.analysis.title + review.analysis.date} {...review} onBack={() => setReview(null)} onDone={close} />
        : <PasteStep onAnalyze={analyze} />}
    </Modal>
  );
}

import { NotebookPen, PenLine, Phone, Trash2, Users } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { askedQuestions, questionLines } from '@shared/questions';
import type { Application, DebriefWithApplication } from '@shared/schema';
import { formatDate, formatTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useDebriefs, useDeleteDebrief, usePipeline, useSaveDebrief } from '@/lib/queries';
import { Button } from '../ui/button';
import { useConfirm } from '../ui/confirm';
import { DebriefForm, FEELING_LABELS, emptyDebrief, toDraft, type DebriefDraft } from './debrief-form';
import { QuestionList } from './question-list';

const NO_DEBRIEFS: readonly DebriefWithApplication[] = [];
const MAX_SUGGESTED = 6;

function DebriefItem({ debrief, onEdit }: { debrief: DebriefWithApplication; onEdit: () => void }) {
  const remove = useDeleteDebrief();
  const confirm = useConfirm();
  const questions = questionLines(debrief.questions);
  const time = formatTime(debrief.date);
  const facts = [
    debrief.feeling !== null && t('Ressenti : {0}', FEELING_LABELS[debrief.feeling]),
    debrief.salary && t('Salaire annoncé : {0}', debrief.salary),
    debrief.answerBy && t('Réponse promise pour le {0}', formatDate(debrief.answerBy)),
  ].filter(Boolean);

  const onDelete = async () => {
    const ok = await confirm({ title: t('Supprimer cette note ?'), description: t('L’échange reste dans l’historique de la candidature.'), confirmLabel: t('Supprimer'), danger: true });
    if (ok) remove.mutate(debrief.id);
  };

  return (
    <li className="rounded-xl p-4 ring-1 ring-line">
      <div className="flex items-center gap-2">
        {debrief.kind === 'call' ? <Phone className="size-4 text-muted" aria-hidden /> : <Users className="size-4 text-muted" aria-hidden />}
        <h3 className="text-sm font-semibold text-fg">{debrief.kind === 'call' ? t('Appel') : t('Entretien')}</h3>
        <span className="text-xs text-muted">{formatDate(debrief.date)}{time && ` · ${time}`}</span>
        <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={onEdit} aria-label={t('Modifier la note')}><PenLine /></Button>
        <Button variant="ghost" size="icon-sm" className="hover:text-rose-600" onClick={() => void onDelete()} aria-label={t('Supprimer la note')}><Trash2 /></Button>
      </div>
      {facts.length > 0 && <p className="mt-1.5 text-xs text-muted">{facts.join(' · ')}</p>}
      {questions.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-fg marker:text-muted">
          {questions.map((question, i) => <li key={`${i}-${question}`}>{question}</li>)}
        </ul>
      )}
      {debrief.notes && <p className="mt-3 text-sm break-words whitespace-pre-wrap text-fg/80">{debrief.notes}</p>}
    </li>
  );
}

interface DebriefPanelProps {
  application: Application;
  /** Gardé par la fiche : changer d'onglet ne perd pas la saisie. */
  draft: DebriefDraft | null;
  onDraftChange: (draft: DebriefDraft | null) => void;
}

export function DebriefPanel({ application, draft, onDraftChange }: DebriefPanelProps) {
  const { data: debriefs = NO_DEBRIEFS } = useDebriefs();
  const save = useSaveDebrief();
  const closed = usePipeline().groupOf(application.status) === 'closed';
  const own = debriefs.filter((d) => d.applicationId === application.id);
  const elsewhere = useMemo(
    () => askedQuestions(debriefs.filter((d) => d.applicationId !== application.id)).slice(0, MAX_SUGGESTED),
    [debriefs, application.id],
  );
  const planned = application.nextActionAt === null ? null : { action: application.nextAction, date: application.nextActionAt };

  const onSave = () => {
    if (!draft || save.isPending) return;
    const { id, ...input } = draft;
    save.mutate({ id, applicationId: application.id, input }, {
      onSuccess: () => {
        onDraftChange(null);
        toast.success(t('Note enregistrée'));
      },
    });
  };

  return (
    <div className="space-y-5">
      {draft ? (
        <DebriefForm key={draft.id ?? 'new'} draft={draft} onChange={onDraftChange} onSave={onSave} onCancel={() => onDraftChange(null)} saving={save.isPending} planned={planned} closed={closed} />
      ) : (
        <Button variant="primary" onClick={() => onDraftChange(emptyDebrief('interview'))}><NotebookPen /> {t('Noter un entretien ou un appel')}</Button>
      )}
      {own.length > 0 && (
        <ul className="space-y-3">
          {own.filter((d) => d.id !== draft?.id).map((d) => <DebriefItem key={d.id} debrief={d} onEdit={() => onDraftChange(toDraft(d))} />)}
        </ul>
      )}
      {own.length === 0 && !draft && elsewhere.length === 0 && (
        <p className="text-sm text-muted">{t('Notez les questions juste après : elles vous serviront à préparer le prochain entretien.')}</p>
      )}
      {elsewhere.length > 0 && (
        <section aria-labelledby="asked-title">
          <h3 id="asked-title" className="mb-2 text-sm font-semibold text-fg">{t('Questions déjà posées ailleurs')}</h3>
          <QuestionList questions={elsewhere} />
        </section>
      )}
    </div>
  );
}

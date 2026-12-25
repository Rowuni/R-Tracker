import { Copy, MessageCircleQuestion, MessageSquareText, PenLine, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { askedQuestions } from '@shared/questions';
import type { Answer } from '@shared/schema';
import { QuestionList } from '@/components/notebook/question-list';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Modal } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc';
import { useDiscard } from '@/hooks/use-discard';
import { copyText } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { useAnswers, useDebriefs, useDeleteAnswer, useSaveAnswer } from '@/lib/queries';

type Tab = 'answers' | 'questions';

const SUGGESTIONS = [t('Disponibilité'), t('Présentation'), t('Prétentions salariales'), t('Portfolio')];

function AnswerForm({ answer, onChange, onClose }: { answer: Partial<Answer>; onChange: () => void; onClose: () => void }) {
  const save = useSaveAnswer();
  const [label, setLabel] = useState(answer.label ?? '');
  const [text, setText] = useState(answer.text ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: answer.id, input: { label: label.trim(), text: text.trim() } }, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} onChange={onChange} className="space-y-4">
      <Field label={t('Titre')} htmlFor="answer-label">
        <Input id="answer-label" value={label} maxLength={80} autoFocus={!answer.label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <Field label={t('Texte à copier')} htmlFor="answer-text">
        <Textarea id="answer-text" rows={6} maxLength={3000} value={text} autoFocus={Boolean(answer.label)} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={!label.trim() || !text.trim() || save.isPending}>{t('Enregistrer')}</Button>
      </div>
    </form>
  );
}

function Answers({ answers, onEdit }: { answers: readonly Answer[]; onEdit: (answer: Partial<Answer>) => void }) {
  const remove = useDeleteAnswer();
  const confirm = useConfirm();
  if (answers.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquareText />} title={t('Ne retapez plus les mêmes réponses')}
        description={t('Écrivez-les une fois, puis copiez-les d’un clic, ici ou depuis l’extension de navigateur.')}
        action={SUGGESTIONS.map((label) => <Button key={label} onClick={() => onEdit({ label })}><Plus /> {label}</Button>)}
      />
    );
  }
  const onDelete = async (answer: Answer) => {
    const ok = await confirm({ title: t('Supprimer « {0} » ?', answer.label), confirmLabel: t('Supprimer'), danger: true });
    if (ok) remove.mutate(answer.id);
  };
  return (
    <Card>
      <ul className="divide-y divide-line">
        {answers.map((answer) => (
          <li key={answer.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 py-4">
            <div className="min-w-0 flex-[1_1_14rem]">
              <h2 className="text-sm font-semibold text-fg">{answer.label}</h2>
              <p className="mt-1 max-h-40 overflow-y-auto text-sm break-words whitespace-pre-wrap text-fg/80">{answer.text}</p>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" onClick={() => void copyText(answer.text, t('« {0} » copié', answer.label))}><Copy /> {t('Copier')}</Button>
              <Button size="icon-sm" variant="ghost" onClick={() => onEdit(answer)} aria-label={t('Modifier « {0} »', answer.label)}><PenLine /></Button>
              <Button size="icon-sm" variant="ghost" className="hover:text-rose-600" onClick={() => void onDelete(answer)} aria-label={t('Supprimer « {0} »', answer.label)}><Trash2 /></Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Questions() {
  const { data: debriefs = [], isLoading } = useDebriefs();
  const questions = useMemo(() => askedQuestions(debriefs), [debriefs]);
  if (isLoading) return <PageLoader />;
  if (questions.length === 0) {
    return (
      <EmptyState
        icon={<MessageCircleQuestion />} title={t('Aucune question notée')}
        description={t('Après un entretien, ouvrez l’onglet « Carnet » de la candidature et notez ce qu’on vous a demandé.')}
      />
    );
  }
  return <Card><CardBody className="pt-2"><QuestionList questions={questions} /></CardBody></Card>;
}

export function PreparationPage() {
  const { data: answers = [], isLoading } = useAnswers();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Partial<Answer> | null>(null);
  const { markDirty, requestClose, forceClose } = useDiscard(() => setEditing(null));
  const tab: Tab = params.get('vue') === 'questions' ? 'questions' : 'answers';
  if (isLoading) return <PageLoader />;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Préparation')}
        actions={
          <>
            <Segmented<Tab>
              label={t('Sections')} value={tab} onChange={(value) => setParams(value === 'questions' ? { vue: 'questions' } : {})}
              options={[{ value: 'answers', label: t('Réponses prêtes') }, { value: 'questions', label: t('Questions déjà posées') }]}
            />
            {tab === 'answers' && answers.length > 0 && <Button variant="primary" onClick={() => setEditing({})}><Plus /> {t('Nouvelle réponse')}</Button>}
          </>
        }
      />
      {tab === 'answers' ? <Answers answers={answers} onEdit={setEditing} /> : <Questions />}
      <Modal open={editing !== null} onOpenChange={(open) => { if (!open) void requestClose(); }} title={editing?.id ? t('Modifier la réponse') : t('Nouvelle réponse')}>
        {editing && <AnswerForm key={editing.id ?? editing.label ?? 'new'} answer={editing} onChange={markDirty} onClose={forceClose} />}
      </Modal>
    </div>
  );
}

import { useId, useState } from 'react';
import { ISO_DATE_TIME_RE, isValidISODate, toLocalISODateTime } from '@shared/dates';
import type { Debrief, DebriefData, DebriefKind } from '@shared/schema';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';
import { DateInput } from '../ui/date-input';
import { Field, Input, Select, Textarea } from '../ui/field';
import { Segmented } from '../ui/misc';

export const FEELING_LABELS: Readonly<Record<number, string>> = {
  1: t('Très mauvais'), 2: t('Mauvais'), 3: t('Mitigé'), 4: t('Bon'), 5: t('Très bon'),
};

export type DebriefDraft = DebriefData & { id?: string };

export const emptyDebrief = (kind: DebriefKind): DebriefDraft => ({
  kind, date: toLocalISODateTime(new Date()), questions: '', salary: '', feeling: null, notes: '', answerBy: null,
});

export function toDraft({ id, kind, date, questions, salary, feeling, notes, answerBy }: Debrief): DebriefDraft {
  return { id, kind, date, questions, salary, feeling, notes, answerBy };
}

export const isPromiseValid = (answerBy: string | null): boolean => answerBy === null || isValidISODate(answerBy);

interface DebriefFormProps {
  draft: DebriefDraft;
  onChange: (draft: DebriefDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  /** Action déjà prévue sur la candidature, que la date promise remplacerait. */
  planned: { action: string; date: string } | null;
  /** Candidature close : elle n'a plus de rappel. */
  closed: boolean;
}

export const replacedAction = ({ action, date }: { action: string; date: string }): string =>
  t('Remplace l’action prévue le {0} : {1}', formatDate(date), action || t('Action prévue'));

export function DebriefForm({ draft, onChange, onSave, onCancel, saving, planned, closed }: DebriefFormProps) {
  const id = useId();
  // Fixé à l'ouverture : une date en cours de saisie n'a pas encore d'heure.
  const [withTime] = useState(draft.date.length > 10);
  const set = (patch: Partial<DebriefDraft>) => onChange({ ...draft, ...patch });
  const dateValid = ISO_DATE_TIME_RE.test(draft.date) && isValidISODate(draft.date.slice(0, 10));
  const promiseValid = isPromiseValid(draft.answerBy);
  const filled = [draft.questions, draft.salary, draft.notes].some((v) => v.trim() !== '') || draft.feeling !== null || draft.answerBy !== null;

  return (
    <form
      className="space-y-4 rounded-xl bg-subtle/60 p-4 ring-1 ring-line"
      onSubmit={(e) => {
        e.preventDefault();
        if (dateValid && promiseValid && filled) onSave();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<DebriefKind>
          label={t('Type d’échange')} value={draft.kind} onChange={(kind) => set({ kind })}
          options={[{ value: 'interview', label: t('Entretien') }, { value: 'call', label: t('Appel') }]}
        />
        <DateInput
          className="min-w-48 flex-1" aria-label={t('Date de l’échange')} withTime={withTime} required
          value={draft.date} invalid={!dateValid} onChange={(date) => set({ date })}
        />
      </div>
      <Field label={t('Questions posées')} note={t('une par ligne')} htmlFor={`${id}-questions`}>
        <Textarea id={`${id}-questions`} rows={4} maxLength={5000} autoFocus value={draft.questions} onChange={(e) => set({ questions: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Ressenti')} htmlFor={`${id}-feeling`}>
          <Select id={`${id}-feeling`} value={draft.feeling ?? ''} onChange={(e) => set({ feeling: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">{t('Non précisé')}</option>
            {Object.entries(FEELING_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>
        <Field label={t('Salaire annoncé')} htmlFor={`${id}-salary`}>
          <Input id={`${id}-salary`} maxLength={100} value={draft.salary} onChange={(e) => set({ salary: e.target.value })} />
        </Field>
      </div>
      <Field label={t('Notes')} htmlFor={`${id}-notes`}>
        <Textarea id={`${id}-notes`} rows={3} maxLength={5000} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <Field
        label={t('Réponse promise pour le')} htmlFor={`${id}-answer-by`}
        error={promiseValid ? undefined : t('Date invalide')}
        hint={planned && draft.answerBy
          ? replacedAction(planned)
          : closed ? undefined : t('Un rappel apparaîtra ce jour-là sur le tableau de bord.')}
      >
        <DateInput id={`${id}-answer-by`} value={draft.answerBy ?? ''} invalid={!promiseValid} onChange={(v) => set({ answerBy: v === '' ? null : v })} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={!dateValid || !promiseValid || !filled || saving}>{t('Enregistrer la note')}</Button>
      </div>
    </form>
  );
}

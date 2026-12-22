import type { ReactNode } from 'react';
import type { ApplicationData } from '@shared/schema';
import { COMMON_SOURCES, WORK_MODES, type WorkMode } from '@shared/work';
import { DateInput } from '../ui/date-input';
import { Field, Input, Select, Textarea } from '../ui/field';
import { Stars } from '../ui/stars';
import { StatusSelect } from './status-badge';
import { TagInput } from './tag-input';
import { DATE_FORMAT_PATTERNS, useDateFormat } from '@/lib/date-format';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
export type FormErrors = Partial<Record<keyof ApplicationData, string>>;
type DateKey = 'startDate' | 'appliedAt' | 'deadline' | 'nextActionAt';

interface ApplicationFormProps {
  value: ApplicationData;
  onChange: (next: ApplicationData) => void;
  errors: FormErrors;
  tagSuggestions: readonly string[];
  autoFocus?: boolean;
  statusLocked?: boolean;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function ApplicationForm({ value, onChange, errors, tagSuggestions, autoFocus, statusLocked }: ApplicationFormProps) {
  const [dateFormat] = useDateFormat();
  const set = <K extends keyof ApplicationData>(key: K, v: ApplicationData[K]) => onChange({ ...value, [key]: v });
  const text = (key: keyof ApplicationData) => ({
    id: `f-${key}`,
    value: (value[key] as string | null) ?? '',
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
    invalid: Boolean(errors[key]),
  });
  const date = (key: DateKey) => ({
    id: `f-${key}`,
    value: value[key] ?? '',
    onChange: (v: string) => set(key, v === '' ? null : v),
    invalid: Boolean(errors[key]),
  });
  // Le message du schéma cite AAAA-MM-JJ, pas le format choisi.
  const dateError = (key: DateKey) => (errors[key] ? t('Date invalide (format {0})', DATE_FORMAT_PATTERNS[dateFormat]) : undefined);

  return (
    <div className="space-y-7" data-tour="application-form">
      <Section title={t('Offre')}>
        <Field label={t('Entreprise *')} htmlFor="f-company" error={errors.company}>
          <Input {...text('company')} placeholder={t('Ex. Doctolib')} data-autofocus={autoFocus || undefined} />
        </Field>
        <Field label={t('Poste')} htmlFor="f-position" error={errors.position}>
          <Input {...text('position')} placeholder={t('Ex. Stage assistant chef de projet')} />
        </Field>
        <Field label={t('Statut')} htmlFor="f-status">
          <StatusSelect id="f-status" disabled={statusLocked} value={value.status} onChange={(s) => set('status', s)} />
        </Field>
        <Field label={t('Intérêt')} htmlFor="f-interest">
          <div className="flex h-9 items-center">
            <Stars value={value.interest} onChange={(n) => set('interest', n)} size="md" />
          </div>
        </Field>
        <Field label={t('Lien de l’offre')} htmlFor="f-url" error={errors.url} className="sm:col-span-2">
          <Input {...text('url')} type="url" placeholder="https://…" />
        </Field>
        <Field label={t('Lieu')} htmlFor="f-location">
          <Input {...text('location')} placeholder={t('Ex. Paris')} />
        </Field>
        <Field label={t('Mode de travail')} htmlFor="f-workMode">
          <Select id="f-workMode" value={value.workMode} onChange={(e) => set('workMode', e.target.value as WorkMode | '')}>
            <option value="">{t('Non précisé')}</option>
            {WORK_MODES.map((m) => (
              <option key={m} value={m}>{WORK_MODE_LABELS[m]}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('Source')} htmlFor="f-source">
          <Input {...text('source')} list="sources-list" placeholder={t('LinkedIn, WTTJ…')} />
          <datalist id="sources-list">
            {COMMON_SOURCES.map((s) => <option key={s} value={s} />)}
          </datalist>
        </Field>
        <Field label={t('Rémunération')} htmlFor="f-salary">
          <Input {...text('salary')} placeholder={t('Ex. 1 600 € brut/mois')} />
        </Field>
        <Field label={t('Date de début')} htmlFor="f-startDate" error={dateError('startDate')}>
          <DateInput {...date('startDate')} />
        </Field>
        <Field label={t('Durée')} htmlFor="f-duration">
          <Input {...text('duration')} placeholder={t('Ex. 4 mois')} />
        </Field>
        <Field label={t('Date limite de candidature')} htmlFor="f-deadline" error={dateError('deadline')} hint={t('Rappelée la semaine qui précède')}>
          <DateInput {...date('deadline')} />
        </Field>
      </Section>

      <Section title={t('Suivi')}>
        <Field label={t('Date de candidature')} htmlFor="f-appliedAt" error={dateError('appliedAt')} hint={t('Renseignée automatiquement à l’envoi')}>
          <DateInput {...date('appliedAt')} />
        </Field>
        <Field label={t('Prochaine action le')} htmlFor="f-nextActionAt" error={dateError('nextActionAt')}>
          <DateInput {...date('nextActionAt')} />
        </Field>
        <Field label={t('Prochaine action')} htmlFor="f-nextAction" className="sm:col-span-2">
          <Input {...text('nextAction')} placeholder={t('Ex. Relancer par mail, préparer l’entretien technique…')} />
        </Field>
        <Field label={t('Tags')} htmlFor="f-tags" className="sm:col-span-2">
          <TagInput id="f-tags" value={value.tags} onChange={(tags) => set('tags', tags)} suggestions={tagSuggestions} />
        </Field>
      </Section>

      <Section title={t('Contact')}>
        <Field label={t('Nom')} htmlFor="f-contactName">
          <Input {...text('contactName')} placeholder={t('Ex. Camille Martin (RH)')} />
        </Field>
        <Field label={t('Email')} htmlFor="f-contactEmail">
          <Input {...text('contactEmail')} type="email" placeholder="prenom.nom@entreprise.com" />
        </Field>
      </Section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-fg">{t('Notes')}</h3>
        <Textarea
          id="f-notes"
          value={value.notes}
          onChange={(e) => set('notes', e.target.value)}
          rows={5}
          placeholder={t('Missions, stack technique, impressions, questions à poser…')}
        />
      </section>
    </div>
  );
}

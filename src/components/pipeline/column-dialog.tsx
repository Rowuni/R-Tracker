import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  PHASES,
  TONES,
  deletionProblem,
  type Phase,
  type Pipeline,
  type PipelineColumn,
  type Tone,
} from '@shared/pipeline';
import { normalizeText } from '@shared/text';
import { cn } from '@/lib/cn';
import { useCreateColumn, usePipeline, useUpdateColumn } from '@/lib/queries';
import { toneStyle } from '@/lib/status-style';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { Field, Input, Select } from '../ui/field';
import { t, tt } from '@/lib/i18n';
import { PHASE_META, SUGGESTED_COLUMNS, TONE_LABELS } from '@/lib/labels';
/** Création (éventuellement après une colonne donnée) ou modification d'une colonne. */
export type ColumnDialogTarget = { mode: 'create'; after?: PipelineColumn } | { mode: 'edit'; column: PipelineColumn };

interface ColumnDialogProps {
  target: ColumnDialogTarget | null;
  onClose: () => void;
}

export function ColumnDialog({ target, onClose }: ColumnDialogProps) {
  return (
    <Modal
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      title={target?.mode === 'edit' ? t('Modifier « {0} »', target.column.label) : t('Nouvelle colonne')}
    >
      {target && <ColumnForm target={target} onClose={onClose} />}
    </Modal>
  );
}

function TonePicker({ value, onChange }: { value: Tone; onChange: (tone: Tone) => void }) {
  return (
    <div role="radiogroup" aria-label={t('Couleur')} className="flex flex-wrap gap-1.5">
      {TONES.map((tone) => (
        <button
          key={tone}
          type="button"
          role="radio"
          aria-checked={value === tone}
          aria-label={TONE_LABELS[tone]}
          title={TONE_LABELS[tone]}
          onClick={() => onChange(tone)}
          className={cn('flex size-7 items-center justify-center rounded-full text-white transition hover:scale-110', toneStyle(tone).dot)}
        >
          {value === tone && <Check className="size-4" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}

/** Colonnes courantes absentes du pipeline (ni par leur identifiant, ni par leur nom). */
function missingSuggestions(pipeline: Pipeline): readonly PipelineColumn[] {
  const labels = new Set(pipeline.columns.map((c) => normalizeText(c.label)));
  return SUGGESTED_COLUMNS.filter((c) => !pipeline.isVisible(c.id) && !labels.has(normalizeText(c.label)));
}

function ColumnForm({ target, onClose }: { target: ColumnDialogTarget; onClose: () => void }) {
  const pipeline = usePipeline();
  const create = useCreateColumn();
  const update = useUpdateColumn();
  const edited = target.mode === 'edit' ? target.column : null;
  const neighbour = target.mode === 'create' ? target.after : undefined;
  const [label, setLabel] = useState(edited?.label ?? '');
  const [description, setDescription] = useState(edited?.description ?? '');
  const [tone, setTone] = useState<Tone>(edited?.tone ?? 'lime');
  const [phase, setPhase] = useState<Phase>(edited?.phase ?? neighbour?.phase ?? 'responded');
  const locked = edited ? deletionProblem(pipeline, edited.id) : null;
  const pending = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const fields = { label: label.trim(), description: description.trim(), tone, phase };
    const options = {
      onSuccess: () => {
        toast.success(edited ? t('Colonne modifiée') : t('Colonne « {0} » ajoutée', fields.label));
        onClose();
      },
    };
    if (edited) update.mutate({ id: edited.id, patch: fields }, options);
    // « Nouvelle colonne » ajoute à droite ; le menu d'une colonne insère juste après elle.
    else create.mutate({ ...fields, afterId: (neighbour ?? pipeline.columns.at(-1))?.id }, options);
  };

  const suggestions = edited ? [] : missingSuggestions(pipeline);
  const apply = (c: PipelineColumn) => {
    setLabel(c.label);
    setDescription(c.description);
    setTone(c.tone);
    setPhase(c.phase);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {suggestions.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-muted">{t('Colonnes courantes')}</p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((c) => (
              <button
                key={c.id} type="button" onClick={() => apply(c)} title={c.description}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm ring-1 ring-inset transition-colors',
                  label === c.label ? 'bg-accent/10 font-medium text-fg ring-accent/50' : 'text-fg ring-line hover:bg-subtle',
                )}
              >
                <span className={cn('size-2 rounded-full', toneStyle(c.tone).dot)} aria-hidden /> {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={t('Nom')} htmlFor="c-label">
        <Input id="c-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder={t('Ex. Étude de cas')} autoFocus required />
      </Field>
      <Field label={t('Cette colonne signifie')} htmlFor="c-phase" hint={locked ? tt(locked) : PHASE_META[phase].hint}>
        <Select id="c-phase" value={phase} onChange={(e) => setPhase(e.target.value as Phase)} disabled={locked !== null}>
          {PHASES.map((p) => <option key={p} value={p}>{PHASE_META[p].label}</option>)}
        </Select>
      </Field>
      <Field label={t('Couleur')}>
        <TonePicker value={tone} onChange={setTone} />
      </Field>
      <Field label={t('Description (facultatif)')} htmlFor="c-description">
        <Input id="c-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder={t('Affichée quand la colonne est vide')} />
      </Field>
      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={onClose}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={label.trim() === '' || pending}>
          {edited ? t('Enregistrer') : t('Ajouter la colonne')}
        </Button>
      </div>
    </form>
  );
}

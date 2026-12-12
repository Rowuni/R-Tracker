import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { PipelineColumn } from '@shared/pipeline';
import { pluralize } from '@/lib/format';
import { useDeleteColumn, usePipeline } from '@/lib/queries';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { Field, Select } from '../ui/field';
import { t } from '@/lib/i18n';

interface DeleteColumnDialogProps {
  column: PipelineColumn | null;
  /** Nombre de candidatures dans la colonne. */
  count: number;
  onClose: () => void;
}

export function DeleteColumnDialog({ column, count, onClose }: DeleteColumnDialogProps) {
  return (
    <Modal
      open={column !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t('Supprimer « {0} » ?', column?.label ?? '')}
      description={count > 0 ? t('Aucune candidature n’est perdue : choisissez où les déplacer.') : t('La colonne est vide. L’historique des candidatures est conservé.')}
    >
      {column && <DeleteForm key={column.id} column={column} count={count} onClose={onClose} />}
    </Modal>
  );
}

function DeleteForm({ column, count, onClose }: { column: PipelineColumn; count: number; onClose: () => void }) {
  const pipeline = usePipeline();
  const remove = useDeleteColumn();
  const others = pipeline.columns.filter((c) => c.id !== column.id);
  // Par défaut, une colonne de même signification : les statistiques ne bougent pas.
  const [moveTo, setMoveTo] = useState((others.find((c) => c.phase === column.phase) ?? others[0])?.id ?? '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    remove.mutate(
      { id: column.id, moveTo },
      {
        onSuccess: ({ moved }) => {
          toast.success(moved > 0 ? t('Colonne supprimée, {0}', pluralize(moved, 'candidature déplacée', 'candidatures déplacées')) : t('Colonne supprimée'));
          onClose();
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {count > 0 && (
        <Field label={t('Déplacer {0} vers', pluralize(count, 'candidature'))} htmlFor="d-target">
          <Select id="d-target" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            {others.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t('Annuler')}</Button>
        <Button type="submit" variant="danger" disabled={remove.isPending}>{t('Supprimer la colonne')}</Button>
      </div>
    </form>
  );
}

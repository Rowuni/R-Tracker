import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { t } from '@/lib/i18n';
import { useResetData } from '@/lib/queries';
import { FoldPanel } from './panel';
import { SettingRow } from './setting-row';
import { UninstallRow } from './uninstall-row';

function ResetForm({ onDone }: { onDone: () => void }) {
  const reset = useResetData();
  const [typed, setTyped] = useState('');
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      reset.mutate(undefined, { onSuccess: () => { toast.success(t('Toutes les données ont été supprimées')); onDone(); } });
    }}>
      <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="SUPPRIMER" autoFocus aria-label={t('Confirmation')} />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t('Annuler')}</Button>
        <Button type="submit" variant="danger" disabled={typed !== 'SUPPRIMER' || reset.isPending}>{t('Supprimer définitivement')}</Button>
      </div>
    </form>
  );
}

function ResetRow() {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow
      label={t('Supprimer les candidatures de toutes les recherches')}
      hint={t('Vos colonnes, vos recherches, leurs profils et votre CV sont conservés.')}
    >
      <Button variant="danger" onClick={() => setOpen(true)}>{t('Tout supprimer')}</Button>
      <Modal open={open} onOpenChange={setOpen} title={t('Supprimer toutes les données ?')}
        description={t('Action irréversible. Tapez SUPPRIMER pour confirmer.')}>
        <ResetForm onDone={() => setOpen(false)} />
      </Modal>
    </SettingRow>
  );
}

export function DangerCard() {
  return <FoldPanel id="danger" title={t('Zone de danger')}><div className="space-y-4"><ResetRow /><UninstallRow /></div></FoldPanel>;
}

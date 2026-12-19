import { PackageX } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { DELETE_DATA_CONFIRMATION, type UninstallStatus } from '@shared/system';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { Switch } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSystem, useUninstall } from '@/lib/queries';

function methodDescription(status: UninstallStatus): string {
  switch (status.method) {
    case 'uninstaller':
      return t('R-Tracker se ferme, puis le programme de désinstallation de Windows retire l’application.');
    case 'trash':
      return t('R-Tracker se ferme, puis l’application est mise à la corbeille : vous pouvez l’y retrouver.');
    default:
      return t('R-Tracker se ferme et ne se lancera plus à l’ouverture de session. Le paquet reste installé : retirez-le ensuite avec cette commande, dans un terminal.');
  }
}

function Command({ command }: { command: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-2">
      <code className="font-mono text-xs text-fg break-all">{command}</code>
      <Button size="sm" variant="ghost" onClick={() => void copyText(command)}>{t('Copier')}</Button>
    </div>
  );
}

function UninstallDialog({ status, open, onOpenChange }: { status: UninstallStatus; open: boolean; onOpenChange: (open: boolean) => void }) {
  const uninstall = useUninstall();
  const [deleteData, setDeleteData] = useState(false);
  const [deleteBackups, setDeleteBackups] = useState(false);
  const [typed, setTyped] = useState('');
  const started = uninstall.data;
  const hasBackupCopies = status.backupFolder !== null && status.backupCopies > 0;

  const reset = () => {
    setDeleteData(false);
    setDeleteBackups(false);
    setTyped('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    uninstall.mutate(
      { deleteData, deleteBackups: deleteData && deleteBackups, confirm: deleteData ? typed : undefined },
      { onError: (error) => toast.error(errorMessage(error)) },
    );
  };

  if (started) {
    // R-Tracker se ferme : la fenêtre disparaît d'elle-même, rien à confirmer de plus.
    return (
      <Modal open={open} onOpenChange={() => undefined} title={t('R-Tracker se ferme…')}>
        {started.command ? (
          <div className="space-y-2">
            <p className="text-sm text-fg">{t('Pour finir, tapez dans un terminal :')}</p>
            <Command command={started.command} />
          </div>
        ) : (
          <p className="text-sm text-muted">{t('R-Tracker se ferme et se désinstalle.')}</p>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
      title={t('Désinstaller R-Tracker ?')}
      description={methodDescription(status)}
    >
      <form className="space-y-4" onSubmit={submit}>
        {status.command && <Command command={status.command} />}
        <Switch
          checked={deleteData}
          onChange={(enabled) => {
            setDeleteData(enabled);
            if (!enabled) {
              setDeleteBackups(false);
              setTyped('');
            }
          }}
          label={t('Supprimer aussi mes données')}
          description={t('Candidatures, historique, réglages, sauvegardes automatiques et journal des erreurs, dans {0}. Impossible à annuler.', status.dataFolder)}
        />
        {!deleteData && (
          <p className="text-xs text-muted">{t('Vos données restent dans {0} : elles sont reprises si vous réinstallez R-Tracker.', status.dataFolder)}</p>
        )}
        {deleteData && hasBackupCopies && (
          <Switch
            checked={deleteBackups}
            onChange={setDeleteBackups}
            label={t('Supprimer aussi mes copies de sauvegarde dans {0}', status.backupFolder ?? '')}
            description={t('{0} de cet ordinateur. Les copies des autres ordinateurs et vos autres fichiers restent.', pluralize(status.backupCopies, 'copie'))}
          />
        )}
        {deleteData && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted">{t('Action irréversible. Tapez SUPPRIMER pour confirmer.')}</p>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={DELETE_DATA_CONFIRMATION} autoFocus aria-label={t('Confirmation')} />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>{t('Annuler')}</Button>
          <Button type="submit" variant="danger" disabled={uninstall.isPending || (deleteData && typed !== DELETE_DATA_CONFIRMATION)}>
            {t('Désinstaller')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Seulement avec l'application installée : lancée depuis le code source, il n'y a rien à retirer. */
export function UninstallCard() {
  const { data: system } = useSystem();
  const [open, setOpen] = useState(false);
  const status = system?.uninstall;
  if (!status?.available) return null;
  return (
    <Card>
      <CardHeader
        icon={<PackageX />}
        title={t('Désinstaller R-Tracker')}
        description={t('Retire R-Tracker de cet ordinateur. Vos données restent, sauf si vous choisissez de les supprimer.')}
      />
      <CardBody>
        <Button onClick={() => setOpen(true)}>{t('Désinstaller…')}</Button>
        <UninstallDialog status={status} open={open} onOpenChange={setOpen} />
      </CardBody>
    </Card>
  );
}

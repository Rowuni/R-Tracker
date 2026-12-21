import { CircleCheck, Copy, Download, Puzzle, RefreshCw } from 'lucide-react';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Kbd } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { formatDateTime } from '@/lib/format';
import { t, tx } from '@/lib/i18n';
import { useExtensionStatus, useRenewPairing } from '@/lib/queries';
import { toast } from 'sonner';

export function ExtensionCard() {
  const { data: status } = useExtensionStatus();
  const renew = useRenewPairing();
  const newCode = () => renew.mutate(undefined, {
    onSuccess: () => toast.success(t('Nouveau code : collez-le dans l’extension.')),
    onError: (error) => toast.error(errorMessage(error)),
  });
  const code = (text: string) => <code className="rounded bg-subtle px-1 py-px font-mono text-[0.85em] text-fg">{text}</code>;
  return (
    <Card>
      <CardHeader
        icon={<Puzzle />}
        title={t('Extension de navigateur')}
        description={t('Ajoutez l’offre que vous lisez à « À trier » en un clic, depuis LinkedIn, Indeed, Welcome to the Jungle ou tout autre site d’emploi.')}
        action={status && (
          <a href={status.downloadUrl} download className={buttonClasses('primary', 'sm')}>
            <Download /> {t('Télécharger l’extension')}
          </a>
        )}
      />
      <CardBody className="space-y-3">
        {status?.lastSeenAt && (
          <p role="status" className="flex items-center gap-1.5 text-xs font-medium text-accent">
            <CircleCheck className="size-3.5" />
            {t('Extension installée, utilisée pour la dernière fois le {0}.', formatDateTime(status.lastSeenAt))}
          </p>
        )}
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg marker:text-muted">
          <li>{t('Téléchargez l’extension, puis décompressez l’archive dans un dossier que vous garderez.')}</li>
          <li>{tx('Ouvrez la page des extensions du navigateur : {0} dans Chrome ou Brave, {1} dans Edge.', code('chrome://extensions'), code('edge://extensions'))}</li>
          <li>{t('Activez le mode développeur, cliquez sur « Charger l’extension non empaquetée » et choisissez le dossier décompressé.')}</li>
          <li>{t('Au premier clic, collez dans l’extension le code d’appairage ci-dessous.')}</li>
          <li>{tx('Sur une offre, cliquez sur l’icône de R-Tracker ou faites {0} : vérifiez les champs préremplis, puis ajoutez.', <><Kbd>Alt</Kbd> <Kbd>{t('Maj')}</Kbd> <Kbd>S</Kbd></>)}</li>
        </ol>
        {status && (
          <div className="space-y-1.5 rounded-xl bg-subtle p-3 ring-1 ring-line">
            <p className="text-xs font-medium text-muted">{t('Code d’appairage')}</p>
            <p className="break-all font-mono text-xs text-fg" data-testid="pairing-code">{status.pairingCode}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void copyText(status.pairingCode, t('Code copié'))}><Copy /> {t('Copier')}</Button>
              <Button size="sm" variant="ghost" onClick={newCode} disabled={renew.isPending}><RefreshCw /> {t('Nouveau code')}</Button>
            </div>
            <p className="text-xs text-muted">{t('Gardez-le pour vous : il permet d’ajouter des offres et de voir celles que vous suivez. « Nouveau code » déconnecte les navigateurs déjà reliés.')}</p>
          </div>
        )}
        <p className="text-xs text-muted">
          {t('L’extension ne parle qu’à R-Tracker, sur cet ordinateur : elle lit la page seulement quand vous cliquez, et peut seulement ajouter des offres. Firefox et Safari ne sont pas encore pris en charge.')}
        </p>
      </CardBody>
    </Card>
  );
}

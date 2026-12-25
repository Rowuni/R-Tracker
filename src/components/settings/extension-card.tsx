import { Copy, Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { ExtensionStatus } from '@shared/system';
import { Button, buttonClasses } from '@/components/ui/button';
import { Kbd, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { formatDateTime } from '@/lib/format';
import { t, tx } from '@/lib/i18n';
import { useExtensionStatus, useRenewPairing } from '@/lib/queries';
import { DialogButton, Panel } from './panel';

function ExtensionSteps() {
  const code = (text: string) => <code className="rounded bg-subtle px-1 py-px font-mono text-[0.85em] text-fg">{text}</code>;
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg marker:text-muted">
      <li>{t('Téléchargez l’extension, puis décompressez l’archive dans un dossier que vous garderez.')}</li>
      <li>{tx('Ouvrez {0} (Chrome, Brave) ou {1} (Edge). Firefox et Safari ne sont pas encore pris en charge.', code('chrome://extensions'), code('edge://extensions'))}</li>
      <li>{t('Activez le mode développeur, cliquez sur « Charger l’extension non empaquetée » et choisissez le dossier décompressé.')}</li>
      <li>{tx('Sur une offre, cliquez sur l’icône de R-Tracker ou faites {0}. La première fois, collez le code d’appairage.', <><Kbd>Alt</Kbd> <Kbd>{t('Maj')}</Kbd> <Kbd>S</Kbd></>)}</li>
    </ol>
  );
}

function PairingCode({ code }: { code: string }) {
  const renew = useRenewPairing();
  const newCode = () => renew.mutate(undefined, {
    onSuccess: () => toast.success(t('Nouveau code : collez-le dans l’extension.')),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <div>
      <p className="text-sm font-medium text-fg">{t('Code d’appairage')}</p>
      <div className="mt-1.5 flex items-center gap-1 rounded-lg bg-subtle p-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-fg" data-testid="pairing-code">{code}</code>
        <Button size="sm" variant="ghost" onClick={() => void copyText(code, t('Code copié'))}><Copy /> {t('Copier le code')}</Button>
        <Button size="icon-sm" variant="ghost" aria-label={t('Nouveau code')} title={t('Nouveau code : déconnecte les navigateurs déjà reliés')} onClick={newCode} disabled={renew.isPending}><RefreshCw /></Button>
      </div>
      <p className="mt-1.5 text-xs text-muted">{t('Gardez-le pour vous : il permet d’ajouter des offres et de savoir lesquelles vous suivez.')}</p>
    </div>
  );
}

function ExtensionBody({ status }: { status: ExtensionStatus }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg">{t('Ajoute à R-Tracker l’offre ouverte dans votre navigateur.')}</p>
      {status.lastSeenAt && (
        <p role="status" className="text-sm text-muted">
          {t('Extension installée, utilisée pour la dernière fois le {0}.', formatDateTime(status.lastSeenAt))}
        </p>
      )}
      <PairingCode code={status.pairingCode} />
      <div className="flex flex-wrap gap-2">
        <a href={status.downloadUrl} download className={buttonClasses('secondary', 'sm')}><Download /> {t('Télécharger l’extension')}</a>
        <DialogButton label={t('Comment installer l’extension')} title={t('Comment installer l’extension')}><ExtensionSteps /></DialogButton>
      </div>
    </div>
  );
}

export function ExtensionCard() {
  const { data: status } = useExtensionStatus();
  return (
    <Panel id="extension" title={t('Extension de navigateur')}>
      {status ? <ExtensionBody status={status} /> : <Spinner />}
    </Panel>
  );
}

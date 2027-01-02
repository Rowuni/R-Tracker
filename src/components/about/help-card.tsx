import { Bug, Code, Copy, FileText, GraduationCap, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Panel } from '@/components/settings/panel';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { openTutorial } from '@/lib/dialogs';
import { usePlaying } from '@/lib/game-mode';
import { t } from '@/lib/i18n';
import { CONTACT_EMAIL, REPOSITORY_URL } from '@/lib/project';
import { useSystem } from '@/lib/queries';
import { ActionTile } from './action-list';

const openLog = () => api.openErrorLog().catch((error) => toast.info(errorMessage(error)));

export function HelpCard() {
  const { data: system } = useSystem();
  const playing = usePlaying();
  return (
    <Panel id="aide" title={t('Aide et contact')} fill>
      <ul aria-label={t('Aide et contact')} className="grid flex-1 gap-3 sm:auto-rows-fr sm:grid-cols-2">
        {!playing && <ActionTile icon={GraduationCap} tone="emerald" onClick={openTutorial}>{t('Relancer la visite guidée')}</ActionTile>}
        <ActionTile icon={Bug} tone="rose" href={`${REPOSITORY_URL}/issues/new/choose`}>{t('Signaler un problème')}</ActionTile>
        <ActionTile icon={Code} tone="violet" href={REPOSITORY_URL}>{t('Code source')}</ActionTile>
        <ActionTile
          icon={Mail} tone="sky" href={`mailto:${CONTACT_EMAIL}`}
          extra={<Button size="sm" onClick={() => void copyText(CONTACT_EMAIL, t('Adresse copiée'))}><Copy /> {t('Copier l’adresse')}</Button>}
        >
          {CONTACT_EMAIL}
        </ActionTile>
      </ul>
      {system?.errorLog && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button size="sm" onClick={() => void openLog()}><FileText /> {t('Ouvrir le journal des erreurs')}</Button>
          <p className="min-w-0 flex-1 basis-48 text-xs text-muted">{t('Relisez le journal avant de le joindre à un signalement.')}</p>
        </div>
      )}
    </Panel>
  );
}

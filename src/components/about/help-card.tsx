import { Bug, Code, Copy, FileText, GraduationCap, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Panel } from '@/components/settings/panel';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { openTutorial } from '@/lib/dialogs';
import { t } from '@/lib/i18n';
import { CONTACT_EMAIL, REPOSITORY_URL } from '@/lib/project';
import { useSystem } from '@/lib/queries';
import { ActionList, ActionRow, StaticRow } from './action-list';

const openLog = () => api.openErrorLog().catch((error) => toast.info(errorMessage(error)));

export function HelpCard() {
  const { data: system } = useSystem();
  return (
    <Panel id="aide" title={t('Aide et contact')}>
      <ActionList label={t('Aide et contact')}>
        <ActionRow icon={GraduationCap} onClick={openTutorial}>{t('Relancer la visite guidée')}</ActionRow>
        <ActionRow icon={Bug} href={`${REPOSITORY_URL}/issues/new/choose`}>{t('Signaler un problème')}</ActionRow>
        {system?.errorLog && <ActionRow icon={FileText} onClick={() => void openLog()}>{t('Ouvrir le journal des erreurs')}</ActionRow>}
        <ActionRow icon={Code} href={REPOSITORY_URL}>{t('Code source')}</ActionRow>
        <StaticRow icon={Mail}>
          <a href={`mailto:${CONTACT_EMAIL}`} className="min-w-0 flex-1 basis-48 truncate hover:underline">{CONTACT_EMAIL}</a>
          <Button size="sm" onClick={() => void copyText(CONTACT_EMAIL, t('Adresse copiée'))}><Copy /> {t('Copier l’adresse')}</Button>
        </StaticRow>
      </ActionList>
      {system?.errorLog && <p className="mt-2 text-xs text-muted">{t('Relisez le journal avant de le joindre à un signalement.')}</p>}
    </Panel>
  );
}

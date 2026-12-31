import { Bug, Code, Copy, FileText, GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import { Panel } from '@/components/settings/panel';
import { SettingRow } from '@/components/settings/setting-row';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { openTutorial } from '@/lib/dialogs';
import { t } from '@/lib/i18n';
import { CONTACT_EMAIL, REPOSITORY_URL } from '@/lib/project';
import { useSystem } from '@/lib/queries';
import { ExternalLink } from './external-link';

const openLog = () => api.openErrorLog().catch((error) => toast.info(errorMessage(error)));

export function HelpCard() {
  const { data: system } = useSystem();
  return (
    <Panel id="aide" title={t('Aide et contact')}>
      <div className="-my-3 divide-y divide-line [&>*]:py-3">
        <SettingRow label={t('Revoir comment marche chaque page')}>
          <Button size="sm" onClick={openTutorial}><GraduationCap /> {t('Relancer la visite guidée')}</Button>
        </SettingRow>
        <SettingRow label={t('Quelque chose ne marche pas')}>
          <ExternalLink href={`${REPOSITORY_URL}/issues/new/choose`} icon={Bug}>{t('Signaler un problème')}</ExternalLink>
        </SettingRow>
        {system?.errorLog && (
          <SettingRow label={t('Journal des erreurs')} hint={t('À joindre à un signalement de bug, après avoir relu ce qu’il contient.')}>
            <Button size="sm" onClick={() => void openLog()}><FileText /> {t('Ouvrir le journal')}</Button>
          </SettingRow>
        )}
        <SettingRow
          label={t('Une question, une idée ?')}
          hint={<a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent hover:underline">{CONTACT_EMAIL}</a>}
        >
          <Button size="sm" onClick={() => void copyText(CONTACT_EMAIL, t('Adresse copiée'))}><Copy /> {t('Copier l’adresse')}</Button>
        </SettingRow>
        <SettingRow label={t('Voir comment R-Tracker est fait')}>
          <ExternalLink href={REPOSITORY_URL} icon={Code}>{t('Code source')}</ExternalLink>
        </SettingRow>
      </div>
    </Panel>
  );
}

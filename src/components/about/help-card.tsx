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
import { ExternalLink } from './external-link';

const openLog = () => api.openErrorLog().catch((error) => toast.info(errorMessage(error)));

/** Deux par ligne ; un bouton resté seul prend toute la largeur. */
const WIDE = 'flex-1 basis-52';

export function HelpCard() {
  const { data: system } = useSystem();
  return (
    <Panel id="aide" title={t('Aide et contact')}>
      <div className="flex flex-wrap gap-2">
        <Button className={WIDE} onClick={openTutorial}><GraduationCap /> {t('Relancer la visite guidée')}</Button>
        <ExternalLink size="md" className={WIDE} href={`${REPOSITORY_URL}/issues/new/choose`} icon={Bug}>{t('Signaler un problème')}</ExternalLink>
        {system?.errorLog && <Button className={WIDE} onClick={() => void openLog()}><FileText /> {t('Ouvrir le journal des erreurs')}</Button>}
        <ExternalLink size="md" className={WIDE} href={REPOSITORY_URL} icon={Code}>{t('Code source')}</ExternalLink>
      </div>
      {system?.errorLog && <p className="mt-2 text-xs text-muted">{t('Relisez le journal avant de le joindre à un signalement.')}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4">
        <Mail className="size-4 shrink-0 text-muted" aria-hidden />
        <a href={`mailto:${CONTACT_EMAIL}`} className="min-w-0 flex-1 basis-52 truncate text-sm font-medium text-accent hover:underline">{CONTACT_EMAIL}</a>
        <Button size="sm" onClick={() => void copyText(CONTACT_EMAIL, t('Adresse copiée'))}><Copy /> {t('Copier l’adresse')}</Button>
      </div>
    </Panel>
  );
}

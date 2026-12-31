import { Newspaper } from 'lucide-react';
import { Panel } from '@/components/settings/panel';
import { HIGHLIGHTS } from '@/lib/highlights';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { ActionList, ActionRow } from './action-list';
import { ExternalLink } from './external-link';

export function NewsCard() {
  return (
    <Panel
      id="nouveautes" title={t('Nouveautés')}
      action={<span className="-my-1"><ExternalLink href={repositoryFile('CHANGELOG.md')} icon={Newspaper}>{t('Toutes les versions')}</ExternalLink></span>}
    >
      <ActionList label={t('Nouveautés')}>
        {HIGHLIGHTS.map(({ label, to }) => <ActionRow key={label} to={to}>{label}</ActionRow>)}
      </ActionList>
    </Panel>
  );
}

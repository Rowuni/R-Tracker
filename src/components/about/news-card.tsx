import { Newspaper } from 'lucide-react';
import { Panel } from '@/components/settings/panel';
import { HIGHLIGHTS } from '@/lib/highlights';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { PageRow } from './action-list';
import { ExternalLink } from './external-link';

export function NewsCard() {
  return (
    <Panel
      id="nouveautes" title={t('Nouveautés')}
      action={<span className="-my-1"><ExternalLink href={repositoryFile('CHANGELOG.md')} icon={Newspaper}>{t('Toutes les versions')}</ExternalLink></span>}
    >
      <ul aria-label={t('Nouveautés')} className="space-y-2.5">
        {HIGHLIGHTS.map((highlight) => <PageRow key={highlight.title} {...highlight} />)}
      </ul>
    </Panel>
  );
}

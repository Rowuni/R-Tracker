import { Newspaper } from 'lucide-react';
import { Logo } from '@/components/layout/sidebar';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { useSystem } from '@/lib/queries';
import { ExternalLink } from './external-link';

export function IdentityCard() {
  const { data: system } = useSystem();
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl bg-surface p-5 ring-1 ring-line">
      <Logo className="size-14 shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">R-Tracker</h2>
        {system && <p className="text-sm text-muted">{t('Version {0}', system.version)}</p>}
      </div>
      <ExternalLink href={repositoryFile('CHANGELOG.md')} icon={Newspaper}>{t('Nouveautés')}</ExternalLink>
    </section>
  );
}

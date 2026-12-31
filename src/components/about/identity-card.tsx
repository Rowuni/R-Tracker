import { ChevronRight, Newspaper } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/sidebar';
import { HIGHLIGHTS } from '@/lib/highlights';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { useSystem } from '@/lib/queries';
import { ExternalLink } from './external-link';

export function IdentityCard() {
  const { data: system } = useSystem();
  return (
    <section className="rounded-2xl bg-surface p-5 ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-4">
        <Logo className="size-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">R-Tracker</h2>
          {system && <p className="text-sm text-muted">{t('Version {0}', system.version)}</p>}
        </div>
        <ExternalLink href={repositoryFile('CHANGELOG.md')} icon={Newspaper}>{t('Nouveautés')}</ExternalLink>
      </div>
      <h3 id="highlights-title" className="mt-5 mb-2 text-sm font-semibold text-fg">{t('Ce qui a changé')}</h3>
      <ul aria-labelledby="highlights-title" className="divide-y divide-line overflow-hidden rounded-xl bg-canvas ring-1 ring-line">
        {HIGHLIGHTS.map(({ label, to }) => (
          <li key={label}>
            <Link to={to} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
              {label} <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

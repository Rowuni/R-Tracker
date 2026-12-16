import { PanelLeftClose, PanelLeftOpen, Plus, Search } from 'lucide-react';
import { NavLink } from 'react-router';
import { useReminders } from '@/hooks/use-reminders';
import { cn } from '@/lib/cn';
import { useApplications, useAssistant, usePipeline, useUpdates } from '@/lib/queries';
import { Button } from '../ui/button';
import { Kbd, Spinner } from '../ui/misc';
import { SearchSwitcher } from '../searches';
import { ABOUT_ITEM, NAV_SECTIONS, SETTINGS_ITEM, type NavItem } from './nav';
import { t, tx } from '@/lib/i18n';

/** Le logo garde la même couleur quelle que soit la palette. */
export function Logo({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" className={className} />;
}

interface SidebarProps {
  onNew: () => void;
  /** Absent dans l'application de bureau : la recherche est dans la barre de titre. */
  onSearch?: () => void;
  /** Logo et nom, que la barre de titre de l'application de bureau affiche déjà. */
  brand?: boolean;
  onNavigate?: () => void;
  compact?: boolean;
  onToggleCompact?: () => void;
}

interface Badge {
  count: number;
  title: string;
  urgent?: boolean;
  dot?: boolean;
}

function useBadges(): Record<string, Badge> {
  const { data: apps = [] } = useApplications();
  const { dueCount } = useReminders();
  const { inbox } = usePipeline();
  const { data: updates } = useUpdates();
  return {
    '/': { count: dueCount, title: t('Actions à mener'), urgent: true },
    '/tri': { count: apps.filter((a) => a.status === inbox.id).length, title: t('Offres à trier') },
    [ABOUT_ITEM.to]: { count: updates?.available ? 1 : 0, title: t('Mise à jour disponible'), dot: true },
  };
}

interface NavEntryProps {
  item: NavItem;
  badge?: Badge;
  busy?: boolean;
  compact?: boolean;
  onNavigate?: () => void;
}

function NavEntry({ item: { to, label, icon: Icon }, badge, busy, compact, onNavigate }: NavEntryProps) {
  const visible = badge !== undefined && badge.count > 0;
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onNavigate}
      title={compact ? label : undefined}
      aria-label={!visible ? label : badge.dot ? `${label} (${badge.title})` : `${label} (${badge.title} : ${badge.count})`}
      className={({ isActive }) =>
        cn(
          'relative flex h-9 items-center gap-2.5 rounded-lg text-sm font-medium transition-colors',
          compact ? 'justify-center' : 'px-2.5',
          isActive ? 'bg-accent/12 text-fg [&>svg]:text-accent' : 'text-muted hover:bg-subtle hover:text-fg',
        )
      }
    >
      <Icon className="size-4.5 shrink-0" />
      {!compact && label}
      {busy && <Spinner className={cn('text-accent', compact ? 'absolute top-0.5 right-0.5 size-3' : 'ml-auto')} />}
      {visible && badge.dot && !compact && <span title={badge.title} className="ml-auto size-2 rounded-full bg-accent" aria-hidden />}
      {visible && compact && (
        <span className={cn('absolute top-1 right-2 size-2 rounded-full', badge.urgent ? 'bg-amber-500' : 'bg-accent')} aria-hidden />
      )}
      {visible && !compact && !badge.dot && (
        <span
          title={badge.title}
          className={cn(
            'ml-auto min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums',
            badge.urgent ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-subtle text-muted',
          )}
        >
          {badge.count}
        </span>
      )}
    </NavLink>
  );
}

export function Sidebar({ onNew, onSearch, brand = true, onNavigate, compact = false, onToggleCompact }: SidebarProps) {
  const badges = useBadges();
  const searching = useAssistant().data?.run?.status === 'running';

  return (
    <div className={cn('flex h-full flex-col gap-5 overflow-y-auto py-4', compact ? 'px-2' : 'px-3')}>
      {brand && (
        <div className={cn('flex items-center gap-2.5', compact ? 'justify-center' : 'px-2')}>
          <Logo className="size-7" />
          {!compact && <p className="font-display text-base font-semibold tracking-tight text-fg">{t('R-Tracker')}</p>}
        </div>
      )}

      <div className="-my-2" data-tour="searches">
        <SearchSwitcher compact={compact} onNavigate={onNavigate} />
      </div>

      <div className="space-y-2">
        <Button data-tour="new-application" variant="primary" size={compact ? 'icon' : 'md'} className="w-full" onClick={onNew} aria-label={t('Nouvelle candidature')} title={t('Nouvelle candidature (N)')}>
          <Plus />
          {!compact && tx('Nouvelle candidature{0}', <Kbd className="ml-auto border-current/25 bg-transparent text-current">N</Kbd>)}
        </Button>
        {onSearch && (
          <Button data-tour="command" variant="outline" size={compact ? 'icon' : 'md'} className="w-full justify-start text-muted" onClick={onSearch} aria-label={t('Rechercher')} title={t('Rechercher (Ctrl K)')}>
            <Search className={cn(compact && 'mx-auto')} />
            {!compact && tx('Rechercher{0}', <span className="ml-auto flex gap-0.5"><Kbd>{t('Ctrl')}</Kbd><Kbd>K</Kbd></span>)}
          </Button>
        )}
      </div>

      <nav data-tour="nav" className="flex flex-1 flex-col gap-5" aria-label={t('Navigation principale')}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="space-y-0.5">
            {!compact && <p className="px-2.5 pb-1 text-xs text-muted">{section.label}</p>}
            {section.items.map((item) => (
              <NavEntry key={item.to} item={item} badge={badges[item.to]} busy={item.to === '/assistant' && searching} compact={compact} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
        <div className="mt-auto space-y-0.5">
          <NavEntry item={SETTINGS_ITEM} compact={compact} onNavigate={onNavigate} />
          <NavEntry item={ABOUT_ITEM} badge={badges[ABOUT_ITEM.to]} compact={compact} onNavigate={onNavigate} />
          {onToggleCompact && (
            <button
              type="button"
              onClick={onToggleCompact}
              aria-label={compact ? t('Agrandir le menu') : undefined}
              title={compact ? t('Agrandir le menu') : undefined}
              className={cn('flex h-9 w-full items-center gap-2.5 rounded-lg text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-fg', compact ? 'justify-center' : 'px-2.5')}
            >
              {compact ? <PanelLeftOpen className="size-4.5" /> : <><PanelLeftClose className="size-4.5" /> {t('Réduire le menu')}</>}
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}

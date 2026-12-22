import { Menu, Plus, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWindowControls } from '@/hooks/use-window-controls';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';
import { Kbd } from '../ui/misc';
import { Logo } from './sidebar';

/** Ce qui se clique dans la barre : le reste sert à déplacer la fenêtre. */
const NO_DRAG = '[-webkit-app-region:no-drag]';

interface TitleBarProps {
  onMenu?: () => void;
  onSearch?: () => void;
  onNew?: () => void;
}

/**
 * Barre de titre de l'application de bureau, à la place de celle du système. Les boutons de la
 * fenêtre (réduire, agrandir, fermer) restent ceux du système, dessinés par-dessus à droite
 * (à gauche sous macOS) : la zone utile est donnée par env(titlebar-area-*). Un pixel de plus
 * pour la bordure : sous ces boutons, elle serait cachée.
 */
export function TitleBar({ onMenu, onSearch, onNew }: TitleBarProps) {
  if (!useWindowControls()) return null;
  return (
    <header data-titlebar className="h-[calc(var(--titlebar)+1px)] shrink-0 border-b border-line bg-canvas select-none [-webkit-app-region:drag]">
      <div className="ml-[env(titlebar-area-x,0px)] grid h-full w-[env(titlebar-area-width,100%)] grid-cols-[minmax(max-content,1fr)_minmax(0,26rem)_minmax(max-content,1fr)] items-center gap-2 px-2">
        <div className="flex min-w-0 items-center gap-2">
          {onMenu && (
            <Button variant="ghost" size="icon-sm" className={cn(NO_DRAG, 'lg:hidden')} onClick={onMenu} aria-label={t('Ouvrir le menu')}>
              <Menu />
            </Button>
          )}
          <Logo className="size-4 shrink-0" />
          <span className="truncate font-display text-[13px] font-semibold text-fg">{t('R-Tracker')}</span>
        </div>
        {onSearch ? (
          <button
            type="button"
            data-tour="command"
            onClick={onSearch}
            title={t('Rechercher (Ctrl K)')}
            className={cn(NO_DRAG, 'flex h-7 min-w-0 items-center gap-2 rounded-md bg-subtle/70 px-2.5 text-xs text-muted ring-1 ring-line ring-inset transition-colors hover:bg-subtle hover:text-fg')}
          >
            <Search className="size-3.5 shrink-0" />
            <span className="truncate">{t('Rechercher')}</span>
            <span className="ml-auto hidden gap-0.5 sm:flex">
              <Kbd className="h-4.5">{t('Ctrl')}</Kbd>
              <Kbd className="h-4.5 min-w-4.5">K</Kbd>
            </span>
          </button>
        ) : (
          <span />
        )}
        <div className="flex justify-end">
          {onNew && (
            <Button variant="primary" size="icon-sm" className={cn(NO_DRAG, 'lg:hidden')} onClick={onNew} aria-label={t('Nouvelle candidature')} title={t('Nouvelle candidature (N)')}>
              <Plus />
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

interface WindowFrameProps {
  bar?: ReactNode;
  children: ReactNode;
}

/** Contenu sous la barre de titre (application de bureau seulement). */
export function WindowFrame({ bar = <TitleBar />, children }: WindowFrameProps) {
  return (
    <div className="flex h-full flex-col">
      {bar}
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

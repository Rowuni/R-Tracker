import { Menu, Plus, ServerCrash, X } from 'lucide-react';
import { Suspense, lazy, useState, useEffect } from 'react';
import { Outlet } from 'react-router';
import { useGlobalHotkeys } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { isBoolean, useStoredState } from '@/hooks/use-stored-state';
import { useWindowControls } from '@/hooks/use-window-controls';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useTutorialOpen } from '@/lib/dialogs';
import { useColumns, useLanguageSync, useRemoveTourSample } from '@/lib/queries';
import { ApplicationSheet } from '../applications/application-sheet';
import { SampleDataBanner } from '../sample-data';
import { ArchivedSearchBanner, NewSearchDialog } from '../searches';
import { SyncBanner } from '../sync-banner';
import { Button } from '../ui/button';
import { EmptyState, PageLoader } from '../ui/misc';
import { CommandPalette } from './command-palette';
import { Sidebar } from './sidebar';
import { TitleBar, WindowFrame } from './title-bar';
import { t } from '@/lib/i18n';

const TutorialDialog = lazy(() => import('../tutorial').then((m) => ({ default: m.TutorialDialog })));

export function Layout() {
  const { data, isPending, error, refetch, isFetching } = useColumns();
  if (isPending) return <WindowFrame><PageLoader className="h-full items-center" /></WindowFrame>;
  // Un rechargement raté garde l'affichage.
  if (error && data === undefined) {
    return (
      <WindowFrame>
        <EmptyState
          className="h-full"
          icon={<ServerCrash />}
          title={t('L’application ne répond pas')}
          description={errorMessage(error)}
          action={<Button variant="primary" onClick={() => void refetch()} disabled={isFetching}>{t('Réessayer')}</Button>}
        />
      </WindowFrame>
    );
  }
  return <Shell />;
}

function Shell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useStoredState('sidebar-compact', false, isBoolean);
  const { openNew } = useSheetActions();
  const tutorialOpen = useTutorialOpen();
  const { mutate: removeTourSample } = useRemoveTourSample();
  // Au démarrage aussi : la visite a pu être interrompue par la fermeture de l'application.
  useEffect(() => {
    if (!tutorialOpen) removeTourSample();
  }, [tutorialOpen, removeTourSample]);
  // Application de bureau : la barre de titre porte la recherche et, en fenêtre étroite, le menu.
  const framed = useWindowControls();
  useLanguageSync();

  const onNew = () => openNew(); // Sans l'événement du clic, qui serait pris pour une colonne.
  const onPalette = () => setPaletteOpen(true);
  useGlobalHotkeys({ onPalette, onNew });

  return (
    <WindowFrame bar={<TitleBar onMenu={() => setMenuOpen(true)} onSearch={onPalette} onNew={onNew} />}>
      <div className="flex h-full">
        <aside className={cn('hidden shrink-0 border-r border-line transition-[width] duration-200 lg:block', compact ? 'w-16' : 'w-60')}>
          <Sidebar onNew={onNew} onSearch={framed ? undefined : onPalette} brand={!framed} compact={compact} onToggleCompact={() => setCompact(!compact)} />
        </aside>

        {menuOpen && (
          <div className="fixed inset-x-0 top-(--titlebar) bottom-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setMenuOpen(false)} aria-hidden />
            <aside className="absolute inset-y-0 left-0 w-72 bg-canvas shadow-2xl ring-1 ring-line animate-fade-in">
              <Button variant="ghost" size="icon-sm" className="absolute top-4 right-3" onClick={() => setMenuOpen(false)} aria-label={t('Fermer le menu')}>
                <X />
              </Button>
              <Sidebar
                onNew={() => { setMenuOpen(false); onNew(); }}
                onSearch={() => { setMenuOpen(false); onPalette(); }}
                onNavigate={() => setMenuOpen(false)}
              />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {!framed && (
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 lg:hidden">
              <Button variant="ghost" size="icon" onClick={() => setMenuOpen(true)} aria-label={t('Ouvrir le menu')}><Menu /></Button>
              <span className="font-display font-semibold">{t('R-Tracker')}</span>
              <Button variant="primary" size="icon" className="ml-auto" onClick={onNew} aria-label={t('Nouvelle candidature')}><Plus /></Button>
            </header>
          )}
          <SyncBanner />
          <SampleDataBanner />
          <ArchivedSearchBanner />
          {/* `relative` : sans lui, un texte masqué (sr-only) placé bas dans la page fait défiler aussi la fenêtre. */}
          <main className="relative min-h-0 flex-1 overflow-y-auto">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
        </div>

        <ApplicationSheet />
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        <Suspense fallback={null}>
          {tutorialOpen && <TutorialDialog />}
        </Suspense>
        <NewSearchDialog />
      </div>
    </WindowFrame>
  );
}

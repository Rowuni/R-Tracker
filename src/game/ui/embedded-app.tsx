import { Suspense, createContext, useContext, useEffect, useState } from 'react';
import {
  Outlet, RouterProvider, UNSAFE_DataRouterContext as DataRouterContext, UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext, UNSAFE_RouteContext as RouteContext, createMemoryRouter, useLocation, useSearchParams,
} from 'react-router';
import { APP_PAGES } from '@/App';
import { ApplicationSheet } from '@/components/applications/application-sheet';
import { RouteError } from '@/components/layout/route-error';
import { NewSearchDialog } from '@/components/searches';
import { ConfirmProvider } from '@/components/ui/confirm';
import { PortalContainerContext } from '@/components/ui/portal-container';
import { PageLoader } from '@/components/ui/misc';

interface Embedded {
  onClose: () => void;
}
const EmbeddedContext = createContext<Embedded | null>(null);

function Frame() {
  const [page, setPage] = useState<HTMLElement | null>(null);
  const { pathname } = useLocation();
  return (
    <div ref={setPage} data-page={pathname} className="game-page h-full overflow-hidden bg-canvas text-fg">
      <PortalContainerContext value={page}>
        {page && (
          <ConfirmProvider>
            <main className="h-full overflow-y-auto">
              <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
            </main>
            <ApplicationSheet />
            <NewSearchDialog />
          </ConfirmProvider>
        )}
      </PortalContainerContext>
    </div>
  );
}

/** Une fiche seule : la fermer range la page. */
function SheetOnly() {
  const [params] = useSearchParams();
  const embedded = useContext(EmbeddedContext);
  const closed = !params.has('app');
  useEffect(() => {
    if (closed) embedded?.onClose();
  }, [closed, embedded]);
  return null;
}

const NO_ROUTE = { outlet: null, matches: [], isDataRoute: false };

function createRouter(path: string) {
  return createMemoryRouter(
    [{ element: <Frame />, errorElement: <RouteError />, children: [...APP_PAGES, { path: 'fiche', element: <SheetOnly /> }] }],
    { initialEntries: [path] },
  );
}

export type EmbeddedRouter = ReturnType<typeof createRouter>;

interface EmbeddedAppProps {
  path: string;
  onClose: () => void;
  onNavigate?: (path: string) => void;
}

/**
 * Les vraies pages de R-Tracker sur un tableau du jeu, avec leur propre routeur : leurs liens
 * changent la page du tableau, pas celle de l'application.
 */
export function EmbeddedApp({ path, onClose, onNavigate }: EmbeddedAppProps) {
  const [router] = useState(() => createRouter(path));
  useEffect(() => {
    const stop = onNavigate && router.subscribe(({ location }) => onNavigate(location.pathname));
    return () => stop?.();
  }, [router, onNavigate]);
  useEffect(() => () => router.dispose(), [router]);
  const [embedded] = useState<Embedded>(() => ({ onClose }));
  return (
    // Un routeur dans un routeur est refusé : on lui cache celui de l'application.
    <EmbeddedContext value={embedded}>
      <DataRouterContext value={null}>
        <DataRouterStateContext value={null}>
          <LocationContext value={null as never}>
            <RouteContext value={NO_ROUTE}>
              <RouterProvider router={router} />
            </RouteContext>
          </LocationContext>
        </DataRouterStateContext>
      </DataRouterContext>
    </EmbeddedContext>
  );
}

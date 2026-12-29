import { Suspense, lazy } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { Layout } from './components/layout/layout';
import { RouteError } from './components/layout/route-error';
import { ConfirmProvider } from './components/ui/confirm';
import { PageLoader } from './components/ui/misc';
import { DashboardPage } from './pages/dashboard-page';
import { NotFoundPage } from './pages/not-found-page';

const PipelinePage = lazy(() => import('./pages/pipeline-page').then((m) => ({ default: m.PipelinePage })));
const TriagePage = lazy(() => import('./pages/triage-page').then((m) => ({ default: m.TriagePage })));
const IdeasPage = lazy(() => import('./pages/ideas-page').then((m) => ({ default: m.IdeasPage })));
const ApplicationsPage = lazy(() => import('./pages/applications-page').then((m) => ({ default: m.ApplicationsPage })));
const ImportPage = lazy(() => import('./pages/import-page').then((m) => ({ default: m.ImportPage })));
const SettingsPage = lazy(() => import('./pages/settings-page').then((m) => ({ default: m.SettingsPage })));
const StatsPage = lazy(() => import('./pages/stats-page').then((m) => ({ default: m.StatsPage })));
const AboutPage = lazy(() => import('./pages/about-page').then((m) => ({ default: m.AboutPage })));
const AssistantPage = lazy(() => import('./pages/assistant-page').then((m) => ({ default: m.AssistantPage })));
const GamePage = lazy(() => import('./pages/game-page').then((m) => ({ default: m.GamePage })));

/** Les pages de l'application, aussi affichées dans le jeu. */
export const APP_PAGES: RouteObject[] = [
  { index: true, element: <DashboardPage /> },
  { path: 'pipeline', element: <PipelinePage /> },
  { path: 'candidatures', element: <ApplicationsPage /> },
  { path: 'statistiques', element: <StatsPage /> },
  { path: 'assistant', element: <AssistantPage /> },
  { path: 'tri', element: <TriagePage /> },
  { path: 'idees', element: <IdeasPage /> },
  { path: 'import', element: <ImportPage /> },
  { path: 'parametres', element: <SettingsPage /> },
  { path: 'a-propos', element: <AboutPage /> },
];

function Root() {
  return (
    <ConfirmProvider>
      <Layout />
    </ConfirmProvider>
  );
}

/** Routeur « data », requis par useBlocker. */
export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      ...APP_PAGES,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'jeu',
    errorElement: <RouteError />,
    element: <Suspense fallback={<PageLoader />}><GamePage /></Suspense>,
  },
]);

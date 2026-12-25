import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import { Layout } from './components/layout/layout';
import { RouteError } from './components/layout/route-error';
import { ConfirmProvider } from './components/ui/confirm';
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
const ContactsPage = lazy(() => import('./pages/contacts-page').then((m) => ({ default: m.ContactsPage })));
const PreparationPage = lazy(() => import('./pages/preparation-page').then((m) => ({ default: m.PreparationPage })));
const AssistantPage = lazy(() => import('./pages/assistant-page').then((m) => ({ default: m.AssistantPage })));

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
      { index: true, element: <DashboardPage /> },
      { path: 'pipeline', element: <PipelinePage /> },
      { path: 'candidatures', element: <ApplicationsPage /> },
      { path: 'statistiques', element: <StatsPage /> },
      { path: 'contacts', element: <ContactsPage /> },
      { path: 'preparation', element: <PreparationPage /> },
      { path: 'assistant', element: <AssistantPage /> },
      { path: 'tri', element: <TriagePage /> },
      { path: 'idees', element: <IdeasPage /> },
      { path: 'import', element: <ImportPage /> },
      { path: 'parametres', element: <SettingsPage /> },
      { path: 'a-propos', element: <AboutPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

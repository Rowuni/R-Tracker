import './lib/zod-config';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Toaster, toast } from 'sonner';
import { router } from './App';
import { ApiError, errorMessage } from './lib/api';
import { usePlaying } from './lib/game-mode';
import { redeemSignInCode } from './lib/session';
import { ThemeProvider, useTheme } from './lib/theme';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Court : une IA peut écrire pendant que l'application est ouverte.
      staleTime: 5_000,
      refetchOnWindowFocus: true,
      // Inutile de réessayer un 404.
      retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status === 404),
    },
  },
  mutationCache: new MutationCache({
    // 428 : une confirmation est demandée à l'écran, ce n'est pas un échec.
    onError: (error) => {
      if (!(error instanceof ApiError && error.status === 428)) toast.error(errorMessage(error));
    },
  }),
});

const GameToaster = lazy(() => import('./game/ui/toaster'));

function ThemedToaster() {
  const { resolved } = useTheme();
  if (usePlaying()) return <Suspense fallback={null}><GameToaster /></Suspense>;
  return <Toaster theme={resolved} position="bottom-right" richColors closeButton />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

// Lien collé dans un onglet déjà ouvert : seul le fragment change, sans rechargement.
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#code=')) void redeemSignInCode().then(() => queryClient.resetQueries());
});

void redeemSignInCode().then(() => {
  createRoot(root).render(
    <StrictMode>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <ThemedToaster />
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  );
});

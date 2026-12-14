import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { usePipeline } from '@/lib/queries';

export const NEW_APPLICATION = 'new';

export interface SheetActions {
  open: (id: string) => void;
  openNew: (status?: string) => void;
  close: () => void;
}

interface SheetState extends SheetActions {
  appId: string | null;
  defaultStatus: string | null;
}

/** Sans abonnement à l'URL, pour ne pas redessiner la page appelante. */
export function useSheetActions(): SheetActions {
  const navigate = useNavigate();
  return useMemo(() => {
    const update = (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      const search = next.toString();
      // Chemin absolu, sinon résolu depuis la route appelante.
      void navigate({ pathname: window.location.pathname, search: search ? `?${search}` : '' }, { preventScrollReset: true });
    };
    return {
      open: (id: string) => update({ app: id, status: null }),
      openNew: (status?: string) => update({ app: NEW_APPLICATION, status: status ?? null }),
      close: () => update({ app: null, status: null }),
    };
  }, [navigate]);
}

export function useSheet(): SheetState {
  const [params] = useSearchParams();
  const pipeline = usePipeline();
  const actions = useSheetActions();
  const status = params.get('status');
  return {
    ...actions,
    appId: params.get('app'),
    defaultStatus: status !== null && pipeline.isVisible(status) ? status : null,
  };
}

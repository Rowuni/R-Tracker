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
  /** Identifiant de la candidature ouverte, 'new' pour une création, null si fermé. */
  appId: string | null;
  defaultStatus: string | null;
}

/**
 * Ouvre ou ferme le panneau de détail sans s'abonner à l'URL : la page qui appelle ce hook
 * (pipeline, tableau de bord…) n'est pas redessinée à chaque ouverture de fiche.
 */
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
      // Chemin absolu : un chemin relatif serait résolu depuis la route qui appelle le hook (la mise en page).
      void navigate({ pathname: window.location.pathname, search: search ? `?${search}` : '' }, { preventScrollReset: true });
    };
    return {
      open: (id: string) => update({ app: id, status: null }),
      openNew: (status?: string) => update({ app: NEW_APPLICATION, status: status ?? null }),
      close: () => update({ app: null, status: null }),
    };
  }, [navigate]);
}

/** Le panneau de détail est piloté par l'URL (?app=<id>) : lien direct et bouton retour fonctionnent. */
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

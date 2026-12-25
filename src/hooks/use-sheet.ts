import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { usePipeline } from '@/lib/queries';
import { useUrlUpdate } from './use-url-state';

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

export function useSheetActions(): SheetActions {
  const update = useUrlUpdate();
  return useMemo(() => ({
    open: (id: string) => update({ app: id, status: null, onglet: null }),
    openNew: (status?: string) => update({ app: NEW_APPLICATION, status: status ?? null, onglet: null }),
    close: () => update({ app: null, status: null, onglet: null }),
  }), [update]);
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

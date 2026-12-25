import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import { activePause, endPause, startPause } from '@shared/pause';
import type { Pause } from '@shared/schema';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSettings, useUpdateSettings } from '@/lib/queries';

export interface PauseControls {
  current: Pause | null;
  saving: boolean;
  start: (resumeOn: string) => void;
  resume: () => void;
}

export function usePause(): PauseControls {
  const { pauses } = useSettings();
  const save = useUpdateSettings();
  const today = todayISO();
  return {
    current: activePause(pauses, today),
    saving: save.isPending,
    start: (resumeOn) => save.mutate({ pauses: startPause(pauses, today, resumeOn) }, { onSuccess: () => toast.success(t('En pause jusqu’au {0}', formatDate(resumeOn))) }),
    resume: () => save.mutate({ pauses: endPause(pauses, today) }, { onSuccess: () => toast.success(t('Les rappels ont repris')) }),
  };
}

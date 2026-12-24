import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { newlyUnlocked, type Progress } from '@shared/progress';
import { ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { t } from '@/lib/i18n';
import { useProgress } from '@/lib/queries';

/** Annonce les succès obtenus pendant que R-Tracker est ouvert. `muted` : les exemples de la visite guidée n'en sont pas. */
export function useAchievementToasts(muted: boolean): void {
  const progress = useProgress();
  const previous = useRef<Progress | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = progress;
    if (muted || !before || !progress) return;
    const ids = newlyUnlocked(before, progress);
    if (ids.length === 1) toast.success(t('Succès obtenu : {0}', ACHIEVEMENT_LABELS[ids[0]]));
    else if (ids.length > 1) toast.success(t('{0} succès obtenus', ids.length));
  }, [progress, muted]);
}

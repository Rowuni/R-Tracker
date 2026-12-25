import { useRef } from 'react';
import { useConfirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';

/** Échap ou un clic à côté ne jette pas une saisie : `requestClose` demande d'abord, si quelque chose a changé. */
export function useDiscard(close: () => void) {
  const confirm = useConfirm();
  const dirty = useRef(false);
  return {
    markDirty: () => { dirty.current = true; },
    forceClose: () => {
      dirty.current = false;
      close();
    },
    requestClose: async () => {
      const ok = !dirty.current || (await confirm({
        title: t('Abandonner les modifications ?'), description: t('Les changements non enregistrés seront perdus.'), confirmLabel: t('Abandonner'), danger: true,
      }));
      if (!ok) return;
      dirty.current = false;
      close();
    },
  };
}

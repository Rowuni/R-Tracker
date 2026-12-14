import { useCallback, useEffect, useRef, useState } from 'react';
import { updateProfile, type SearchProfile } from '@shared/profile';
import { useUpdateProfile } from '@/lib/queries';

const SAVE_DELAY_MS = 600;

interface ProfileDraft {
  draft: SearchProfile;
  patch: (changes: Partial<SearchProfile>) => void;
  status: 'saved' | 'saving' | 'error';
}

export function useProfileDraft(saved: SearchProfile): ProfileDraft {
  const { mutate, isPending, isError } = useUpdateProfile();
  const [draft, setDraft] = useState(saved);
  const [waiting, setWaiting] = useState(false);
  const unsaved = useRef<SearchProfile | null>(null);
  const known = useRef(JSON.stringify(saved));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const sent = unsaved.current;
    if (sent === null) return;
    setWaiting(false);
    mutate(sent, {
      onSuccess: (stored) => {
        known.current = JSON.stringify(stored);
        // Échec : la saisie repartira à la prochaine frappe.
        if (unsaved.current === sent) unsaved.current = null;
      },
    });
  }, [mutate]);

  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  // Profil changé ailleurs : repris, sauf saisie en cours.
  useEffect(() => {
    const version = JSON.stringify(saved);
    if (unsaved.current !== null || version === known.current) return;
    known.current = version;
    setDraft(saved);
  }, [saved]);

  const patch = (changes: Partial<SearchProfile>) => {
    const next = updateProfile(draft, changes);
    setDraft(next);
    setWaiting(true);
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  return { draft, patch, status: waiting || isPending ? 'saving' : isError ? 'error' : 'saved' };
}

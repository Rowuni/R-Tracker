import { useCallback, useEffect, useRef, useState } from 'react';
import { updateProfile, type SearchProfile } from '@shared/profile';
import { useUpdateProfile } from '@/lib/queries';

const SAVE_DELAY_MS = 600;

interface ProfileDraft {
  draft: SearchProfile;
  patch: (changes: Partial<SearchProfile>) => void;
  status: 'saved' | 'saving' | 'error';
}

/** Brouillon du profil, enregistré tout seul après une pause de saisie et en quittant la page. */
export function useProfileDraft(saved: SearchProfile): ProfileDraft {
  const { mutate, isPending, isError } = useUpdateProfile();
  const [draft, setDraft] = useState(saved);
  const [waiting, setWaiting] = useState(false);
  /** Saisie pas encore acceptée par le serveur. */
  const unsaved = useRef<SearchProfile | null>(null);
  /** Dernière version serveur prise en compte, pour distinguer nos enregistrements d'un changement fait ailleurs. */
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
        // En cas d'échec, la saisie reste à envoyer : elle repart à la prochaine frappe ou en quittant la page.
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

  // Profil changé ailleurs (sauvegarde restaurée, autre onglet) : on le reprend, sauf saisie en cours.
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

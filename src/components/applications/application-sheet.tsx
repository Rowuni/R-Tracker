import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';
import { NEW_APPLICATION, useSheet } from '@/hooks/use-sheet';
import { useTutorialOpen } from '@/lib/dialogs';
import { usePipeline, useSearches } from '@/lib/queries';
import { useConfirm } from '../ui/confirm';
import { Sheet } from '../ui/dialog';
import { EditApplicationPanel, NewApplicationPanel } from './application-panels';
import { t } from '@/lib/i18n';

function appParam(search: string): string | null {
  return new URLSearchParams(search).get('app');
}

/**
 * Protège les modifications non enregistrées : toute navigation qui ferme ou change la fiche
 * (Échap, bouton Retour, palette de commandes, lien) demande confirmation, ainsi que la fermeture de l'onglet.
 */
function useUnsavedGuard(dirty: { current: boolean }): void {
  const confirm = useConfirm();
  const prompting = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty.current && appParam(currentLocation.search) !== appParam(nextLocation.search),
  );

  useEffect(() => {
    if (blocker.state !== 'blocked' || prompting.current) return;
    prompting.current = true;
    void confirm({
      title: t('Abandonner les modifications ?'),
      description: t('Les changements non enregistrés seront perdus.'),
      confirmLabel: t('Abandonner'),
      danger: true,
    }).then((discard) => {
      prompting.current = false;
      if (discard) {
        dirty.current = false;
        blocker.proceed();
      } else {
        blocker.reset();
      }
    });
  }, [blocker, confirm, dirty]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}

/** Panneau latéral global : création ou détail d'une candidature, piloté par ?app=… */
export function ApplicationSheet() {
  const { appId, defaultStatus, open, close } = useSheet();
  const pipeline = usePipeline();
  // Pendant la visite guidée, la candidature créée part dans « À trier », pour l'étape du tri.
  const touring = useTutorialOpen();
  const dirty = useRef(false);
  useUnsavedGuard(dirty);

  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  // La fiche appartient à la recherche ouverte : en changer la ferme, sans rien enregistrer.
  const active = useSearches().data?.active;
  const shownFor = useRef(active);
  useEffect(() => {
    if (active === undefined || active === shownFor.current) return;
    const first = shownFor.current === undefined;
    shownFor.current = active;
    if (first || appId === null) return;
    dirty.current = false;
    close();
  }, [active, appId, close]);

  return (
    <Sheet
      open={appId !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}
      title={appId === NEW_APPLICATION ? t('Nouvelle candidature') : t('Détail de la candidature')}
    >
      {appId === NEW_APPLICATION && (
        <NewApplicationPanel
          defaultStatus={defaultStatus ?? (touring ? pipeline.inbox.id : pipeline.defaultColumn.id)}
          onDirtyChange={setDirty}
          onCreated={(id) => {
            dirty.current = false;
            open(id);
          }}
          onOpen={open}
        />
      )}
      {appId !== null && appId !== NEW_APPLICATION && (
        <EditApplicationPanel key={appId} id={appId} onDirtyChange={setDirty} onDeleted={close} />
      )}
    </Sheet>
  );
}

import { createContext, useContext } from 'react';

/** Où s'ouvrent menus et boîtes de dialogue : toute la fenêtre, ou la page affichée dans le jeu. */
export const PortalContainerContext = createContext<HTMLElement | null>(null);

export const usePortalContainer = (): HTMLElement | undefined => useContext(PortalContainerContext) ?? undefined;

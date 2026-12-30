import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { DEFAULT_KEYS } from '../core/keys';
import type { ScreenRect } from '../core/shot';
import { CloseSign, signOf, useDevice } from './device';

interface GamePageProps {
  title: string;
  /** Place du tableau, de l'écran ou du carnet ; null tant que la caméra ne l'a pas choisie. */
  rect: ScreenRect | null;
  children: ReactNode;
  hidden?: boolean;
}

/**
 * Page affichée dans le décor : elle est dessinée sous le canevas, qui devient transparent à cet endroit.
 * Volontairement sans role="dialog" : les raccourcis des pages de R-Tracker s'arrêtent quand une boîte
 * de dialogue est ouverte, et ces pages s'affichent ici.
 */
export function GamePage({ title, rect, children, hidden = false }: GamePageProps) {
  return (
    <section
      aria-label={title}
      data-game-window
      style={rect ?? undefined}
      className={cn('absolute flex flex-col overflow-hidden bg-(--g-paper) select-text', (hidden || !rect) && 'hidden')}
    >
      {children}
    </section>
  );
}

/** Bouton de sortie, posé au bord de la page, dans le décor. */
export function PageExit({ rect, onClose }: { rect: ScreenRect; onClose: () => void }) {
  const device = useDevice();
  const beside = rect.left >= 60;
  return (
    <button
      type="button"
      className="g-btn g-btn-icon pointer-events-auto absolute z-20"
      style={beside ? { left: rect.left + rect.width + 14, top: rect.top } : { right: 10, top: Math.max(6, rect.top - 46) }}
      onClick={onClose}
      aria-label={t('Fermer')}
      title={t('Fermer ({0})', signOf('close', DEFAULT_KEYS, device))}
    >
      <CloseSign><X /></CloseSign>
    </button>
  );
}

interface PanelProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** side : à côté de ce que montre la caméra ; center : au milieu. */
  place?: 'side' | 'center';
  hidden?: boolean;
}

const PLACES = {
  side: 'inset-x-3 bottom-3 max-h-[54%] sm:left-auto sm:right-6 sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100%-3rem)] sm:w-[min(27rem,44%)] sm:-translate-y-1/2',
  center: 'inset-x-3 top-1/2 max-h-[calc(100%-1.5rem)] -translate-y-1/2 sm:inset-x-auto sm:left-1/2 sm:w-[min(34rem,calc(100%-2rem))] sm:-translate-x-1/2',
};

/** Petit panneau du jeu, sans assombrir la ville. */
export function Panel({ title, onClose, children, place = 'center', hidden = false }: PanelProps) {
  const device = useDevice();
  return (
    <section aria-label={title} data-game-window className={cn('g-card g-rise absolute z-30 flex flex-col overflow-hidden', PLACES[place], hidden && 'hidden')}>
      <header className="flex shrink-0 items-center gap-2 border-b-4 border-(--g-ink) bg-(--g-soft) py-2 pr-2 pl-4">
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold">{title}</h2>
        <button type="button" className="g-btn g-btn-small g-btn-icon !w-8" onClick={onClose} aria-label={t('Fermer')} title={t('Fermer ({0})', signOf('close', DEFAULT_KEYS, device))}><CloseSign><X /></CloseSign></button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

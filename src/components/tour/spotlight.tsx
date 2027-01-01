import { cn } from '@/lib/cn';
import type { TargetBox } from '@/lib/tour-position';

const PADDING = 6;
const BAR_PADDING = 3;
/** La même avec ou sans cible : deux teintes proches se verraient au changement d'étape. */
const VEIL = 'rgb(10 12 16 / 0.5)';

interface SpotlightProps {
  box: TargetBox | null;
  emphasis: boolean;
  /** Une fenêtre est ouverte : son propre fond prend le relais. */
  hidden: boolean;
}

export function Spotlight({ box, emphasis, hidden }: SpotlightProps) {
  // Fondu un peu après le fond de la fenêtre qui s'ouvre ; retour immédiat quand il disparaît.
  const fade = hidden ? 'opacity-0 transition-opacity delay-50 duration-150 ease-out' : undefined;
  const padding = box?.inBar ? BAR_PADDING : PADDING;
  const frame = box && { top: box.top - padding, left: box.left - padding, width: box.width + 2 * padding, height: box.height + 2 * padding };
  const hole = frame && !box.inBar;
  return (
    <>
      {/* Sous la barre de titre : les boutons de la fenêtre, dessinés par le système, ne s'assombrissent pas. */}
      <div aria-hidden data-tour-veil className={cn('pointer-events-none fixed inset-0 z-[60] [clip-path:inset(var(--titlebar)_0_0_0)]', fade)}>
        {hole ? (
          <div
            key="hole"
            className={cn('fixed rounded-xl ring-2 ring-accent transition-all duration-200', emphasis && 'bg-white/15 ring-4 ring-white')}
            style={{ ...frame, boxShadow: `0 0 0 9999px ${VEIL}` }}
          >
            {emphasis && <div className="absolute inset-0 rounded-xl animate-tour-pulse" />}
          </div>
        ) : (
          <div key="veil" className="fixed inset-0" style={{ background: VEIL }} />
        )}
      </div>
      {frame && box.inBar && <div aria-hidden className={cn('pointer-events-none fixed z-[60] rounded-lg ring-2 ring-accent', fade)} style={frame} />}
    </>
  );
}

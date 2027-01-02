import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type { Keys } from '../core/keys';
import { PAD_BUTTONS } from '../core/pad';
import { SCENTS as ORDER, type Scent } from '../save';
import { PixelIcon } from './pixels';
import { SCENTS } from './texts';

const SIZE = 340;
/** Rayons de la couronne, et jour entre deux parts. */
const [INNER, OUTER, GAP] = [66, 166, 5];
/** Au centre, on ne vise rien : le choix en cours reste. */
const DEAD = 34;
const DEAD_STICK = 0.45;
const ARROWS: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };

/** Direction de chaque part : en haut d'abord, puis dans le sens des aiguilles d'une montre. */
const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** Part visée dans cette direction, y vers le bas. */
const aimed = (x: number, y: number): Scent => ORDER[Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0];

/** Un quart de couronne, tourné vers le haut ; les bords droits laissent le même jour sur toute leur longueur. */
function slice(): string {
  const corner = (radius: number, side: 1 | -1) => {
    const along = Math.sqrt(radius ** 2 - (GAP / 2) ** 2);
    const [a, b] = [(along - GAP / 2) * Math.SQRT1_2, (along + GAP / 2) * Math.SQRT1_2];
    return `${side * a} ${-b}`;
  };
  return `M${corner(OUTER, -1)} A${OUTER} ${OUTER} 0 0 1 ${corner(OUTER, 1)} L${corner(INNER, 1)} A${INNER} ${INNER} 0 0 0 ${corner(INNER, -1)} Z`;
}
const SLICE = slice();

interface ScentWheelProps {
  scent: Scent;
  keys: Keys;
  onPick: (scent: Scent) => void;
  onClose: () => void;
}

/** Roue du flair, tant que l'on tient la touche : on vise avec la souris, les flèches ou un stick, et on relâche. */
export function ScentWheel({ scent, keys, onPick, onClose }: ScentWheelProps) {
  const [aim, setAim] = useState(scent);
  const ring = useRef<HTMLDivElement>(null);
  const pick = (picked: Scent) => {
    if (picked !== scent) onPick(picked);
    onClose();
  };
  const choose = useEffectEvent(() => pick(aim));
  const moves: Readonly<Record<string, readonly [number, number]>> = { ...ARROWS, [keys.forward]: ARROWS.ArrowUp, [keys.right]: ARROWS.ArrowRight, [keys.back]: ARROWS.ArrowDown, [keys.left]: ARROWS.ArrowLeft };
  const press = useEffectEvent((e: KeyboardEvent) => {
    const move = moves[e.code];
    if (!move) return;
    e.preventDefault();
    setAim(aimed(...move));
  });
  const lift = useEffectEvent((e: KeyboardEvent) => { if (e.code === keys.scent) choose(); });

  const point = useEffectEvent((e: PointerEvent) => {
    const box = ring.current?.getBoundingClientRect();
    if (!box) return;
    const [x, y] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2];
    if (Math.hypot(x, y) > DEAD) setAim(aimed(x, y));
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener('keydown', (e) => press(e), { signal });
    window.addEventListener('keyup', (e) => lift(e), { signal });
    window.addEventListener('pointermove', (e) => point(e), { signal });
    window.addEventListener('blur', () => choose(), { signal });
    // Le moteur n'écoute plus la manette : la roue la lit elle-même.
    let frame = 0;
    let held = false;
    const watch = () => {
      frame = requestAnimationFrame(watch);
      const pad = navigator.getGamepads?.().find((each) => each?.connected);
      if (!pad) return;
      const stick = [[pad.axes[0], pad.axes[1]], [pad.axes[2], pad.axes[3]]].find(([x = 0, y = 0]) => Math.hypot(x, y) > DEAD_STICK);
      if (stick) setAim(aimed(stick[0], stick[1]));
      const down = pad.buttons[PAD_BUTTONS.scent]?.pressed ?? false;
      if (held && !down) choose();
      held = down;
    };
    frame = requestAnimationFrame(watch);
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, []);

  const { icon, name } = SCENTS[aim];
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-[#1d2433]/35">
      <div ref={ring} role="radiogroup" aria-label={t('Ce que cherche le flair')} className="g-pop relative max-w-[92vw]" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} className="absolute inset-0 size-full" aria-hidden>
          <circle r={OUTER + 4} fill="var(--g-ink)" />
          {ORDER.map((id, i) => <path key={id} d={SLICE} transform={`rotate(${i * 90})`} fill={id === aim ? 'var(--g-orange)' : 'var(--g-paper)'} />)}
          <circle r={INNER - 6} fill="var(--g-paper)" />
        </svg>
        {ORDER.map((id, i) => {
          const [x, y] = DIRECTIONS[i];
          const away = (INNER + OUTER) / 2;
          return (
            <button
              key={id} type="button" role="radio" aria-checked={id === aim} onClick={() => pick(id)}
              className="absolute grid size-24 -translate-1/2 place-items-center content-center gap-1 font-display text-sm font-bold"
              style={{ left: SIZE / 2 + x * away, top: SIZE / 2 + y * away }}
            >
              <PixelIcon id={SCENTS[id].icon} className={cn('transition-transform', id === aim ? 'size-12' : 'size-9')} />
              {SCENTS[id].name}
            </button>
          );
        })}
        <div className="pointer-events-none absolute inset-0 grid place-items-center content-center gap-1 text-center" aria-hidden>
          <PixelIcon id={icon} className="size-9" />
          <span className="font-display text-sm font-bold">{name}</span>
        </div>
      </div>
    </div>
  );
}

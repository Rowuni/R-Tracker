import { LocateFixed, Minus, Plus } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ComponentProps, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { isTypingTarget, useWindowKeydown } from '@/hooks/use-hotkeys';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type { IconId } from '../core/bitmap';
import type { Point } from '../core/nav';
import type { Engine } from '../engine';
import type { Target } from '../quests';
import { INK, css, paintArrow, paintBlock, paintIcon, paintStreets, paintTown, project, type Lens } from './map-paint';
import { reliefOf } from './map-relief';

/** Un lieu ou une entreprise du plan. */
export interface Stop {
  key: string;
  name: string;
  hint: string;
  /** Nom et détails, prêts à être cherchés. */
  text: string;
  target: Target;
  x: number;
  z: number;
  color: number;
  icon: IconId;
  /** Encore fermé : ni bus, ni guide. */
  locked?: boolean;
  /** Colonne du pipeline ; absente pour les lieux de la ville. */
  status?: string;
}

interface AtlasProps {
  engine: Engine;
  stops: readonly Stop[];
  shown: readonly Stop[];
  hovered: string | null;
  onHover: (key: string | null) => void;
  onTravel: (target: Target) => void;
}

/** Pixels par mètre, au plus près ; et largeur montrée à l'ouverture, en mètres. */
const [CLOSEST, OPENING] = [9, 900];
const STEP = 1.5;

interface Sight {
  x: number;
  z: number;
  scale: number;
}

/** Ce que montre le plan : on s'approche, on se déplace, sans jamais perdre la ville de vue. */
function useSight(canvas: RefObject<HTMLCanvasElement | null>, engine: Engine, me: Point) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [chosen, setChosen] = useState<Sight | null>(null);
  const { area } = reliefOf(engine);
  const fit = Math.min(size.width / area.w, size.height / area.d) || 1;
  // La ville entière quand elle tient ; sinon, les environs du renard.
  const start = useMemo<Sight>(() => (area.w <= OPENING ? { x: area.x + area.w / 2, z: area.z + area.d / 2, scale: fit } : { x: me.x, z: me.z, scale: Math.max(fit, size.width / OPENING) }), [area, fit, me, size.width]);
  const { x, z, scale } = chosen ?? start;
  const lens = useMemo<Lens>(() => ({ x, z, scale, ...size }), [x, z, scale, size]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [canvas]);

  const look = (next: Sight) => {
    const wide = Math.min(CLOSEST, Math.max(fit, next.scale));
    const hold = (v: number, from: number, length: number, seen: number) => (seen >= length ? from + length / 2 : Math.min(from + length - seen / 2, Math.max(from + seen / 2, v)));
    setChosen({ scale: wide, x: hold(next.x, area.x, area.w, size.width / wide), z: hold(next.z, area.z, area.d, size.height / wide) });
  };
  /** Approche en gardant ce point sous la souris. */
  const zoom = (factor: number, px = size.width / 2, py = size.height / 2) => {
    const next = Math.min(CLOSEST, Math.max(fit, scale * factor));
    const [dx, dy] = [px - size.width / 2, py - size.height / 2];
    look({ scale: next, x: x + dx / scale - dx / next, z: z + dy / scale - dy / next });
  };
  const wheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault();
    const rect = canvas.current!.getBoundingClientRect();
    zoom(Math.exp(-Math.sign(e.deltaY) * 0.22), e.clientX - rect.left, e.clientY - rect.top);
  });
  useEffect(() => {
    const element = canvas.current;
    const listen = (e: WheelEvent) => wheel(e);
    element?.addEventListener('wheel', listen, { passive: false });
    return () => element?.removeEventListener('wheel', listen);
  }, [canvas]);
  useWindowKeydown((e) => {
    if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || !['+', '=', '-'].includes(e.key)) return;
    e.preventDefault();
    zoom(e.key === '-' ? 1 / STEP : STEP);
  });
  return { lens, fit, look, zoom };
}

/** Nom cerné de clair, pour se lire sur le plan. */
function paintLabel(g: CanvasRenderingContext2D, text: string, px: number, py: number): void {
  g.font = "600 12px 'Inter Variable', sans-serif";
  g.textAlign = 'center';
  g.lineWidth = 4;
  g.strokeStyle = '#fff8ea';
  g.strokeText(text, px, py);
  g.fillStyle = INK;
  g.fillText(text, px, py);
}

/** Côté d'une entreprise à l'écran : un point de loin, son icône de près. */
const sideAt = (scale: number): number => Math.min(26, Math.max(3, scale * 7));
/** Côté d'un lieu de la ville, toujours le même. */
const LANDMARK = 28;

interface Scene extends Pick<AtlasProps, 'engine' | 'stops' | 'shown' | 'hovered'> {
  lens: Lens;
  me: Engine['outside'];
}

function paintAtlas(g: CanvasRenderingContext2D, { engine, stops, shown, hovered, lens, me }: Scene): void {
  const { scale, width, height } = lens;
  const side = sideAt(scale);
  const visible = new Set(shown);
  paintTown(g, engine, lens);
  if (scale > 1.6) paintStreets(g, engine.streets, lens, Math.min(13, 8 + scale * 1.2));
  const [companies, landmarks] = [stops.filter((s) => s.status !== undefined), stops.filter((s) => s.status === undefined)];
  for (const stop of companies) {
    const [px, py] = project(lens, stop.x, stop.z);
    if (px < -30 || py < -30 || px > width + 30 || py > height + 30) continue;
    g.globalAlpha = visible.has(stop) ? 1 : 0.18;
    paintBlock(g, css(stop.color), px, py, side, side > 8 ? 2 : 1);
    if (side >= 20) paintIcon(g, stop.icon, px, py, side / 15);
    if (scale > 6.5) paintLabel(g, stop.name.length > 22 ? `${stop.name.slice(0, 21)}…` : stop.name, px, py + side / 2 + 13);
  }
  for (const stop of landmarks) {
    const at = project(lens, stop.x, stop.z);
    g.globalAlpha = visible.has(stop) ? 1 : 0.35;
    paintBlock(g, css(stop.color), ...at, LANDMARK);
    paintIcon(g, stop.icon, ...at, 1.75);
  }
  g.globalAlpha = 1;
  const over = stops.find((s) => s.key === hovered);
  if (over) {
    const [px, py] = project(lens, over.x, over.z);
    const big = Math.max(side, over.status === undefined ? LANDMARK : 18) + 8;
    paintBlock(g, css(over.color), px, py, big, 3);
    paintIcon(g, over.icon, px, py, big / 15);
    paintLabel(g, over.name, px, py + big / 2 + 14);
  }
  paintArrow(g, project(lens, me.x, me.z), me.yaw, { size: 10, color: '#ff9440', line: 3 });
}

/** Le lieu sous la souris, le plus proche s'il y en a plusieurs. */
function stopUnder(stops: readonly Stop[], lens: Lens, mx: number, my: number): Stop | null {
  let best: Stop | null = null;
  let nearest = Infinity;
  for (const stop of stops) {
    const [px, py] = project(lens, stop.x, stop.z);
    const distance = Math.max(Math.abs(px - mx), Math.abs(py - my));
    const reach = (stop.status === undefined ? LANDMARK : Math.max(sideAt(lens.scale), 8)) / 2 + 2;
    if (distance > reach || distance >= nearest) continue;
    nearest = distance;
    best = stop;
  }
  return best;
}

/** Au-delà de ces pixels, un clic est un glissement. */
const SLIP = 4;

interface DragOptions extends Pick<AtlasProps, 'hovered' | 'onHover' | 'onTravel'> {
  lens: Lens;
  look: (sight: Sight) => void;
  under: (e: PointerEvent) => Stop | null;
}

/** Glisser déplace le plan ; un clic sans glisser prend le bus. */
function useDrag({ lens: { x, z, scale }, look, under, hovered, onHover, onTravel }: DragOptions): Pick<ComponentProps<'canvas'>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onPointerLeave'> {
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  return {
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, y: e.clientY, moved: 0 };
    },
    onPointerMove: (e) => {
      const from = drag.current;
      if (!from) {
        const key = under(e)?.key ?? null;
        if (key !== hovered) onHover(key);
        return;
      }
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      drag.current = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
      if (drag.current.moved > SLIP) look({ x: x - dx / scale, z: z - dy / scale, scale });
    },
    onPointerUp: (e) => {
      const moved = drag.current?.moved ?? 0;
      drag.current = null;
      const stop = moved <= SLIP ? under(e) : null;
      if (stop && !stop.locked) onTravel(stop.target);
    },
    onPointerCancel: () => { drag.current = null; },
    onPointerLeave: () => { if (!drag.current) onHover(null); },
  };
}

/** Molette ou boutons pour approcher, glisser pour se déplacer. La liste voisine fait la même chose au clavier. */
export function Atlas({ engine, stops, shown, hovered, onHover, onTravel }: AtlasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [me] = useState(() => engine.outside);
  const { lens, fit, look, zoom } = useSight(canvas, engine, me);
  const { scale } = lens;
  useEffect(() => {
    const element = canvas.current;
    const g = element?.getContext('2d');
    if (!element || !g || lens.width === 0) return;
    // Ouvert avant la fin du détail : il se termine ici, le plan complet ne montre pas d'ébauche.
    reliefOf(engine).refine(Infinity);
    const ratio = window.devicePixelRatio;
    element.width = Math.round(lens.width * ratio);
    element.height = Math.round(lens.height * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintAtlas(g, { engine, stops, shown, hovered, lens, me });
  }, [engine, lens, stops, shown, hovered, me]);
  const under = (e: PointerEvent): Stop | null => {
    const rect = canvas.current!.getBoundingClientRect();
    return stopUnder(shown, lens, e.clientX - rect.left, e.clientY - rect.top);
  };
  const pointer = useDrag({ lens, look, under, hovered, onHover, onTravel });
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-[#5eaac8] max-sm:max-h-[45%]">
      <canvas
        ref={canvas}
        aria-hidden
        className={cn('size-full touch-none', hovered ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}
        {...pointer}
      />
      <div className="absolute bottom-3 left-3 flex flex-col gap-1">
        <SightButton label={t('Rapprocher')} hint={t('Rapprocher (+)')} disabled={scale >= CLOSEST} onClick={() => zoom(STEP)}><Plus /></SightButton>
        <SightButton label={t('Éloigner')} hint={t('Éloigner (-)')} disabled={scale <= fit * 1.001} onClick={() => zoom(1 / STEP)}><Minus /></SightButton>
        <SightButton label={t('Me retrouver sur le plan')} onClick={() => look({ x: me.x, z: me.z, scale: Math.max(scale, 3) })}><LocateFixed /></SightButton>
      </div>
    </div>
  );
}

function SightButton({ label, hint = label, ...props }: { label: string; hint?: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="g-btn g-btn-small g-btn-icon !w-9 !min-h-9" aria-label={label} title={hint} {...props} />;
}

import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { t } from '@/lib/i18n';
import type { Company } from '../companies';
import type { IconId } from '../core/bitmap';
import type { Keys } from '../core/keys';
import type { Point } from '../core/nav';
import type { Engine } from '../engine';
import { MAP_SIZES, type MapSize } from '../save';
import { MARKET } from '../world/hub/plaza';
import { SERVICE_SITES } from '../world/layout';
import { signOf, useDevice } from './device';
import { INK, PORT_MARK, companyMarks, css, paintArrow, paintBlock, paintIcon, paintTown, project, type CompanyMark, type Lens } from './map-paint';
import { reliefOf } from './map-relief';

/** Côté du plan, en pixels, et rayon de ville affiché, en mètres. */
const SIZES: Readonly<Record<MapSize, { side: number; range: number }>> = {
  small: { side: 144, range: 46 },
  medium: { side: 216, range: 64 },
  large: { side: 320, range: 90 },
};
/** Marge peinte autour du cadre, en mètres : on la parcourt avant de repeindre. */
const SPARE = 28;

/** Temps accordé au détail du relief sur chaque image, en millisecondes. */
const DETAIL = 2;

interface MinimapProps {
  engine: Engine;
  companies: readonly Company[];
  lots: Readonly<Record<string, number>>;
  size: MapSize;
  keys: Keys;
  /** Montre aussi les grappes et les canetons. */
  nose: boolean;
  street: string | null;
  onResize: (size: MapSize) => void;
  onOpen: () => void;
}

interface View {
  engine: Engine;
  marks: readonly CompanyMark[];
  /** Rayon de ville affiché, en mètres. */
  range: number;
  nose: boolean;
}

const sticker = (g: CanvasRenderingContext2D, icon: IconId, [px, py]: readonly [number, number]) => {
  paintBlock(g, '#fff8ea', px, py, 36);
  paintIcon(g, icon, px, py, 2.5);
};

/** Le décor se peint une fois, plus grand que le cadre, puis glisse ; on le repeint avant d'en voir le bord. */
class MinimapPainter {
  private readonly view: View;
  private readonly g: CanvasRenderingContext2D;
  private readonly size: number;
  private readonly scale: number;
  private readonly sheet = document.createElement('canvas');
  private readonly paper: CanvasRenderingContext2D;
  private painted: { x: number; z: number; town: string } | null = null;
  private shown = '';

  constructor(g: CanvasRenderingContext2D, view: View) {
    this.view = view;
    this.g = g;
    this.size = g.canvas.width;
    this.scale = this.size / (view.range * 2);
    this.sheet.width = this.sheet.height = this.size + Math.ceil(SPARE * this.scale) * 2;
    this.paper = this.sheet.getContext('2d')!;
  }

  draw(): void {
    const { view: { engine, nose, range }, g, size, scale, sheet } = this;
    if (reliefOf(engine).refine(DETAIL)) this.painted = null;
    const { goal, layout, outside: { x, z, yaw } } = engine;
    const finds = nose ? engine.finds.filter((find) => Math.hypot(find.x - x, find.z - z) < range) : [];
    const view = [layout.id, x.toFixed(2), z.toFixed(2), yaw.toFixed(2), goal?.x, goal?.z, finds.length].join();
    if (view === this.shown && this.painted) return;
    this.shown = view;
    const { painted } = this;
    const center = painted?.town === layout.id && Math.max(Math.abs(painted.x - x), Math.abs(painted.z - z)) <= SPARE ? painted : this.repaint(x, z);
    const lens: Lens = { x, z, scale, width: size, height: size };
    g.drawImage(sheet, (center.x - x) * scale + (size - sheet.width) / 2, (center.z - z) * scale + (size - sheet.height) / 2);
    for (const find of finds) sticker(g, find.icon, project(lens, find.x, find.z));
    if (goal) this.paintGoal(project(lens, goal.x, goal.z));
    paintArrow(g, [size / 2, size / 2], yaw, { size: 11, color: '#ffffff', line: 2 });
  }

  private repaint(x: number, z: number): Point {
    const { view: { engine, marks, range }, paper, scale, sheet } = this;
    const lens: Lens = { x, z, scale, width: sheet.width, height: sheet.height };
    const reach = range + SPARE + 4;
    paintTown(paper, engine, lens);
    SERVICE_SITES.forEach((s) => sticker(paper, s.id, project(lens, s.x - Math.sin(s.yaw) * 5, s.z - Math.cos(s.yaw) * 5)));
    sticker(paper, 'port', project(lens, PORT_MARK.x, PORT_MARK.z));
    sticker(paper, 'shop', project(lens, MARKET.x, MARKET.z));
    for (const mark of marks) if (Math.abs(mark.x - x) < reach && Math.abs(mark.z - z) < reach) paintBlock(paper, css(mark.color), ...project(lens, mark.x, mark.z), 20);
    this.painted = { x, z, town: engine.layout.id };
    return this.painted;
  }

  /** Trop loin pour le cadre, la destination reste collée au bord. */
  private paintGoal([gx, gy]: readonly [number, number]): void {
    const { g } = this;
    const half = this.size / 2;
    const k = Math.min(1, (half - 16) / Math.max(Math.hypot(gx - half, gy - half), 1));
    g.fillStyle = '#ff8f2e';
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.beginPath();
    g.arc(half + (gx - half) * k, half + (gy - half) * k, 10, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}

/** Plan en haut de l'écran, centré sur le joueur, à la taille qu'on veut. */
export function Minimap({ engine, companies, lots, size: mapSize, keys, nose, street, onResize, onOpen }: MinimapProps) {
  const { side: pixels, range } = SIZES[mapSize];
  const device = useDevice();
  const step = (by: number) => onResize(MAP_SIZES[MAP_SIZES.indexOf(mapSize) + by] ?? mapSize);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return undefined;
    const painter = new MinimapPainter(g, { engine, marks: companyMarks(companies, lots, engine.layout), range, nose });
    // À chaque image, comme la ville : plus lent, le plan avance par à-coups.
    let frame = 0;
    const tick = () => {
      painter.draw();
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [engine, companies, lots, nose, pixels, range]);
  return (
    <div className="g-card pointer-events-auto relative max-w-[46vw] overflow-hidden" style={{ width: pixels }}>
      <div className="relative max-h-[60vh]" style={{ aspectRatio: 1 }}>
        <button type="button" onClick={onOpen} title={t('Plan de la ville ({0})', signOf('map', keys, device))} aria-label={t('Plan de la ville')} className="block size-full -outline-offset-4!">
          <canvas ref={ref} width={pixels * 2} height={pixels * 2} className="size-full" />
        </button>
        <div className="absolute right-1 bottom-1 flex">
          {mapSize !== 'small' && <button type="button" className={RESIZE} onClick={() => step(-1)} aria-label={t('Réduire le plan')} title={t('Réduire le plan')}><Minimize2 className="size-3.5" /></button>}
          {mapSize !== 'large' && <button type="button" className={RESIZE} onClick={() => step(1)} aria-label={t('Agrandir le plan')} title={t('Agrandir le plan')}><Maximize2 className="size-3.5" /></button>}
        </div>
      </div>
      {street !== null && <p className="truncate border-t-3 border-(--g-ink) bg-[#24487f] px-2 py-1 text-center text-xs font-semibold text-white" title={street}>{street}</p>}
    </div>
  );
}

const RESIZE = 'grid size-6 place-items-center border-2 border-(--g-ink) bg-white hover:bg-(--g-soft) not-first:border-l-0';

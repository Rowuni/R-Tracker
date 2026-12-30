import { Bus, LocateFixed, MapPin, Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { normalizeText } from '@shared/text';
import { isTypingTarget, useWindowKeydown } from '@/hooks/use-hotkeys';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type { Company } from '../companies';
import { iconCells, iconSize, type IconId } from '../core/bitmap';
import type { Engine } from '../engine';
import { usePipeline } from '@/lib/queries';
import type { Target } from '../quests';
import { MAP_SIZES, type MapSize } from '../save';
import { MARKET } from '../world/hub';
import { DECKS, ESPLANADE, KERB, PIER_HEAD, PLAZA, POND, PORT, QUAYS, ROAD, SERVICE_SITES, doorstep, type Layout, type Rect } from '../world/layout';
import type { Terrain } from '../world/terrain';
import { PHASE_ICONS, TONE_COLORS } from '../world/tones';
import { PixelIcon } from './pixels';
import type { Keys } from '../core/keys';
import { signOf, useDevice } from './device';
import { FAR_CLOSED, FAR_HINT, FAR_NAME, MARKET_HINT, MARKET_NAME, PORT_HINT, PORT_NAME, SERVICE_HINTS, SERVICE_NAMES } from './texts';

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Zone couverte par le plan, à partir de son coin nord-ouest. */
interface MapArea {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Les deux îles, le pont, la jetée et le môle. */
function areaOf({ bounds: { cx, cz, hx, hz } }: Terrain): MapArea {
  const [north, south] = [cz - hz - 6, Math.max(cz + hz, PIER_HEAD.z + PIER_HEAD.d / 2) + 6];
  return { x: cx - hx - 6, z: north, w: hx * 2 + 12, d: south - north };
}

/** Largeur du fond, en pixels : le relief peut rester flou, les rues se tracent par-dessus. */
const MAX_WIDTH = 1400;
type Shade = readonly [number, number, number];
/** Mer, rivage et sable ; au-dessus, l'herbe fonce avec l'altitude. */
const SHADES: readonly (readonly [number, Shade])[] = [[-2, [94, 170, 200]], [-0.9, [128, 200, 214]], [-0.2, [240, 222, 170]]];
/** L'herbe, puis la roche et la neige des montagnes. */
const HEIGHTS: readonly (readonly [number, Shade])[] = [[0, [168, 214, 126]], [9, [112, 164, 92]], [15, [150, 152, 142]], [25, [186, 190, 192]], [31, [242, 246, 250]]];
/** Une courbe de niveau tous les deux mètres. */
const CONTOUR = 2;
function shadeAt(h: number, below: number): Shade {
  const low = SHADES.find(([top]) => h < top);
  if (low) return low[1];
  const next = Math.max(1, HEIGHTS.findIndex(([top]) => h < top));
  const [[from, dark], [to, light]] = h >= HEIGHTS[HEIGHTS.length - 1][0] ? [HEIGHTS[HEIGHTS.length - 2], HEIGHTS[HEIGHTS.length - 1]] : [HEIGHTS[next - 1], HEIGHTS[next]];
  const t = Math.min(1, (h - from) / (to - from));
  const line = Math.floor(h / CONTOUR) !== Math.floor(Math.max(0, below) / CONTOUR) ? 0.88 : 1;
  return [0, 1, 2].map((i) => (dark[i] * (1 - t) + light[i] * t) * line) as unknown as Shade;
}

/** Le relief ne change que lorsque la ville s'agrandit. */
let drawn: { id: string; canvas: HTMLCanvasElement } | null = null;
function relief({ layout, terrain }: Pick<Engine, 'layout' | 'terrain'>): HTMLCanvasElement {
  if (drawn?.id === layout.id) return drawn.canvas;
  const area = areaOf(terrain);
  const scale = Math.min(2, MAX_WIDTH / area.w);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.w * scale);
  canvas.height = Math.round(area.d * scale);
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(canvas.width, canvas.height);
  for (let j = 0, at = 0; j < canvas.height; j++) {
    for (let i = 0; i < canvas.width; i++, at += 4) {
      const h = terrain.height(area.x + (i + 0.5) / scale, area.z + (j + 0.5) / scale);
      const [r, gr, b] = shadeAt(h, terrain.height(area.x + (i + 0.5) / scale, area.z + (j + 1.5) / scale));
      image.data[at] = r;
      image.data[at + 1] = gr;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  drawn = { id: layout.id, canvas };
  return canvas;
}

/** Vue sur la ville : le point au milieu du dessin, et des pixels par mètre. */
interface Lens {
  x: number;
  z: number;
  scale: number;
  width: number;
  height: number;
}
const project = ({ x, z, scale, width, height }: Lens, px: number, pz: number): [number, number] => [(px - x) * scale + width / 2, (pz - z) * scale + height / 2];

/** Relief, rues, quais et pont : nets à toutes les échelles. */
function paintTown(g: CanvasRenderingContext2D, engine: Pick<Engine, 'layout' | 'terrain'>, lens: Lens): void {
  const { layout, terrain } = engine;
  const { scale, width, height } = lens;
  const area = areaOf(terrain);
  g.fillStyle = '#5eaac8';
  g.fillRect(0, 0, width, height);
  g.imageSmoothingEnabled = true;
  g.drawImage(relief(engine), ...project(lens, area.x, area.z), area.w * scale, area.d * scale);
  const rect = ({ x, z, w, d }: Rect, color: string) => {
    const [px, py] = project(lens, x - w / 2, z - d / 2);
    if (px > width || py > height || px + w * scale < 0 || py + d * scale < 0) return;
    g.fillStyle = color;
    g.fillRect(px, py, Math.max(1, w * scale), Math.max(1, d * scale));
  };
  const [across, down] = [width / 2 / scale + 12, height / 2 / scale + 12];
  const streets = [layout.near, layout.far].flatMap((plan) => plan.crossing(lens.x - across, lens.z - down, lens.x + across, lens.z + down));
  /** Trace toutes les rues d'un trait de cette largeur. */
  const trace = (wide: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, wide * scale);
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    for (const { path } of streets) path.forEach((p, i) => (i === 0 ? g.moveTo(...project(lens, p.x, p.z)) : g.lineTo(...project(lens, p.x, p.z))));
    g.stroke();
  };
  const pale = '#e8dfcb';
  if (scale > 0.5) trace(KERB * 2, pale);
  if (scale > 0.5) layout.causeways.forEach((r) => rect({ ...r, d: KERB * 2 }, pale));
  rect({ x: 0, z: 0, w: PLAZA * 2 + 20, d: PLAZA * 2 + 20 }, pale);
  rect(ESPLANADE, pale);
  trace(ROAD, '#8b90a0');
  layout.causeways.forEach((r) => rect(r, '#8b90a0'));
  rect({ x: 0, z: 0, w: PLAZA * 2, d: PLAZA * 2 }, '#f0dfb8');
  QUAYS.forEach((r) => rect(r, '#cdc5b8'));
  DECKS.forEach((r) => rect(r, '#b5835a'));
  rect(layout.bridge, '#c8463c');
  rect({ ...layout.bridge, d: ROAD }, '#8b90a0');
  g.fillStyle = '#80c8d6';
  for (const [x, z, r] of [[0, 0, 3.4], [POND.x, POND.z, POND.r]]) {
    const [px, py] = project(lens, x, z);
    g.beginPath();
    g.arc(px, py, r * scale, 0, Math.PI * 2);
    g.fill();
  }
}

/** Un nom écrit le long de sa rue, cerné pour se lire sur le plan. */
function paintStreets(g: CanvasRenderingContext2D, streets: Engine['streets'], lens: Lens, size: number): void {
  const { scale, width, height } = lens;
  g.font = `600 ${size}px 'Inter Variable', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const seen: { name: string; x: number; y: number }[] = [];
  for (const { name, street } of streets) {
    const { x, z, ux, uz } = street.at(street.length / 2);
    const [px, py] = project(lens, x, z);
    if (px < -60 || py < -20 || px > width + 60 || py > height + 20) continue;
    // Une rue qui continue après un carrefour ne répète pas son nom.
    if (g.measureText(name).width > street.length * scale || seen.some((s) => s.name === name && Math.hypot(s.x - px, s.y - py) < size * 18)) continue;
    seen.push({ name, x: px, y: py });
    g.save();
    g.translate(px, py);
    // Toujours lisible de gauche à droite.
    g.rotate(ux < 0 ? Math.atan2(-uz, -ux) : Math.atan2(uz, ux));
    g.lineWidth = size * 0.32;
    g.strokeStyle = '#fff8ea';
    g.strokeText(name, 0, 0);
    g.fillStyle = '#24487f';
    g.fillText(name, 0, 0);
    g.restore();
  }
  g.textBaseline = 'alphabetic';
}

/** Icône cernée d'encre, son milieu au point donné ; `unit` : côté d'un carré. */
function paintIcon(g: CanvasRenderingContext2D, icon: IconId, px: number, py: number, unit: number): void {
  const { width, height } = iconSize(icon);
  const cells = iconCells(icon);
  const [left, bottom] = [px - (width * unit) / 2, py + (height * unit) / 2];
  const edge = unit * 0.4;
  g.fillStyle = '#2b3347';
  for (const cell of cells) g.fillRect(left + cell.x * unit - edge, bottom - (cell.y + 1) * unit - edge, cell.length * unit + edge * 2, unit + edge * 2);
  for (const cell of cells) {
    g.fillStyle = css(cell.color);
    g.fillRect(left + cell.x * unit, bottom - (cell.y + 1) * unit, cell.length * unit + 0.4, unit + 0.4);
  }
}

function paintBlock(g: CanvasRenderingContext2D, color: string, px: number, py: number, side: number, line = 2): void {
  g.fillStyle = color;
  g.strokeStyle = '#2b3347';
  g.lineWidth = line;
  g.fillRect(px - side / 2, py - side / 2, side, side);
  g.strokeRect(px - side / 2, py - side / 2, side, side);
}

interface Mark {
  x: number;
  z: number;
  color: number;
}

interface CompanyMark extends Mark {
  company: Company;
}

function companyMarks(companies: readonly Company[], lots: Readonly<Record<string, number>>, layout: Layout): CompanyMark[] {
  const places = new Map(layout.lots.map((lot) => [lot.index, lot]));
  return companies.flatMap((company) => {
    const lot = places.get(lots[company.key]);
    return lot ? [{ ...doorstep(lot.x, lot.z, lot.yaw, -4.5), color: TONE_COLORS[company.tone], company }] : [];
  });
}

interface MapProps {
  engine: Engine;
  companies: readonly Company[];
  lots: Readonly<Record<string, number>>;
}

/** Côté du plan, en pixels, et rayon de ville affiché, en mètres. */
const SIZES: Readonly<Record<MapSize, { side: number; range: number }>> = {
  small: { side: 144, range: 46 },
  medium: { side: 216, range: 64 },
  large: { side: 320, range: 90 },
};
/** Marge peinte autour du cadre, en mètres : on la parcourt avant de repeindre. */
const SPARE = 28;
const PORT_MARK = { x: PORT.x - 6, z: PORT.z + 4 } as const;

interface MinimapProps extends MapProps {
  size: MapSize;
  keys: Keys;
  /** Montre aussi les grappes et les canetons. */
  nose: boolean;
  street: string | null;
  onResize: (size: MapSize) => void;
  onOpen: () => void;
}

/** Plan en haut de l'écran, centré sur le joueur, à la taille qu'on veut. */
export function Minimap({ engine, companies, lots, size: mapSize, keys, nose, street, onResize, onOpen }: MinimapProps) {
  const { side: pixels, range } = SIZES[mapSize];
  const device = useDevice();
  const step = (by: number) => onResize(MAP_SIZES[MAP_SIZES.indexOf(mapSize) + by] ?? mapSize);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return undefined;
    const size = canvas.width;
    const scale = size / (range * 2);
    // Le décor se peint une fois, plus grand que le cadre, puis glisse ; on le repeint avant d'en voir le bord.
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = size + Math.ceil(SPARE * scale) * 2;
    const paper = sheet.getContext('2d')!;
    let painted: { x: number; z: number; town: string } | null = null;
    const sticker = (on: CanvasRenderingContext2D, icon: IconId, [px, py]: readonly [number, number]) => {
      paintBlock(on, '#fff8ea', px, py, 36);
      paintIcon(on, icon, px, py, 2.5);
    };
    const paint = (x: number, z: number) => {
      const lens: Lens = { x, z, scale, width: sheet.width, height: sheet.height };
      const reach = range + SPARE + 4;
      paintTown(paper, engine, lens);
      SERVICE_SITES.forEach((s) => sticker(paper, s.id, project(lens, s.x - Math.sin(s.yaw) * 5, s.z - Math.cos(s.yaw) * 5)));
      sticker(paper, 'port', project(lens, PORT_MARK.x, PORT_MARK.z));
      sticker(paper, 'shop', project(lens, MARKET.x, MARKET.z));
      for (const mark of companyMarks(companies, lots, engine.layout)) if (Math.abs(mark.x - x) < reach && Math.abs(mark.z - z) < reach) paintBlock(paper, css(mark.color), ...project(lens, mark.x, mark.z), 20);
      painted = { x, z, town: engine.layout.id };
    };
    let shown = '';
    const draw = () => {
      const { x, z, yaw } = engine.outside;
      const { goal } = engine;
      const finds = nose ? engine.finds.filter((find) => Math.hypot(find.x - x, find.z - z) < range) : [];
      const view = [engine.layout.id, x.toFixed(2), z.toFixed(2), yaw.toFixed(2), goal?.x, goal?.z, finds.length].join();
      if (view === shown) return;
      shown = view;
      if (painted?.town !== engine.layout.id || Math.max(Math.abs(painted.x - x), Math.abs(painted.z - z)) > SPARE) paint(x, z);
      const lens: Lens = { x, z, scale, width: size, height: size };
      g.drawImage(sheet, (painted!.x - x) * scale + (size - sheet.width) / 2, (painted!.z - z) * scale + (size - sheet.height) / 2);
      g.lineWidth = 2;
      g.strokeStyle = '#2b3347';
      for (const find of finds) sticker(g, find.icon, project(lens, find.x, find.z));
      if (goal) {
        const [gx, gy] = project(lens, goal.x, goal.z);
        const far = Math.hypot(gx - size / 2, gy - size / 2);
        const k = Math.min(1, (size / 2 - 16) / Math.max(far, 1));
        g.fillStyle = '#ff8f2e';
        g.beginPath();
        g.arc(size / 2 + (gx - size / 2) * k, size / 2 + (gy - size / 2) * k, 10, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.save();
      g.translate(size / 2, size / 2);
      g.rotate(-yaw + Math.PI);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(0, -15);
      g.lineTo(11, 11);
      g.lineTo(0, 5);
      g.lineTo(-11, 11);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    };
    // À chaque image, comme la ville : plus lent, le plan avance par à-coups.
    let frame = 0;
    const tick = () => {
      draw();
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

/** Lieux listés d'un coup : au-delà, la recherche va plus vite. */
const LISTED = 80;

interface TownMapProps extends MapProps {
  onTravel: (target: Target) => void;
  onGuide: (target: Target) => void;
}

interface Stop {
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

/** Pixels par mètre, au plus près ; et largeur montrée à l'ouverture, en mètres. */
const [CLOSEST, OPENING] = [9, 900];
const STEP = 1.5;

export function TownMap({ engine, companies, lots, onTravel, onGuide }: TownMapProps) {
  const [query, setQuery] = useState('');
  const [hovered, setHovered] = useState<string | null>(null);
  const [column, setColumn] = useState<string | null>(null);
  const { layout, open } = engine;
  const pipeline = usePipeline();
  const stops = useMemo<Stop[]>(() => {
    const places: Omit<Stop, 'text'>[] = [
      ...SERVICE_SITES.map(({ id, x, z, yaw }) => ({ key: id, name: SERVICE_NAMES[id], hint: SERVICE_HINTS[id], icon: id, target: { service: id }, x: x - Math.sin(yaw) * 5, z: z - Math.cos(yaw) * 5, color: 0xfff8ea })),
      { key: 'port', name: PORT_NAME, hint: PORT_HINT, icon: 'port', target: { spot: 'port' }, ...PORT_MARK, color: 0xfff8ea },
      { key: 'market', name: MARKET_NAME, hint: MARKET_HINT, icon: 'shop', target: { spot: 'market' }, ...MARKET, color: 0xfff8ea },
      { key: 'far', name: FAR_NAME, hint: open ? FAR_HINT : FAR_CLOSED, icon: open ? 'bridge' : 'lock', locked: !open, target: { spot: 'far' }, x: layout.bridge.x, z: layout.bridge.z, color: 0xfff8ea },
      ...companyMarks(companies, lots, layout).map(({ company, ...mark }) => ({
        ...mark, key: `c-${company.key}`, name: company.name, icon: PHASE_ICONS[company.phase], target: { company: company.key }, status: company.status,
        hint: [pipeline.get(company.status).label, t('Rue {0}', company.place.label), ...[...company.applications, ...company.rejected, ...company.abandoned].slice(0, 6).map((a) => a.position)].filter(Boolean).join(' · '),
      })),
    ];
    return places.map((place) => ({ ...place, text: normalizeText(`${place.name} ${place.hint}`) }));
  }, [companies, lots, layout, open, pipeline]);
  /** Légende : les colonnes de la personne, avec leurs couleurs, et combien d'entreprises y sont. */
  const legend = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { status } of stops) if (status !== undefined) counts.set(status, (counts.get(status) ?? 0) + 1);
    return [...counts].map(([id, count]) => ({ ...pipeline.get(id), id, count })).sort((a, b) => pipeline.rank(a.id) - pipeline.rank(b.id));
  }, [stops, pipeline]);
  const wanted = normalizeText(query);
  const shown = useMemo(() => stops.filter((s) => (column === null || s.status === column) && (wanted === '' || s.text.includes(wanted))), [stops, wanted, column]);
  return (
    <div className="flex min-h-0 flex-1 max-sm:flex-col">
      <Atlas engine={engine} stops={stops} shown={shown} hovered={hovered} onHover={setHovered} onTravel={onTravel} />
      <div className="flex min-h-0 flex-1 flex-col border-(--g-ink) max-sm:border-t-3 sm:max-w-88 sm:border-l-3">
        <div className="space-y-2 p-3">
          <input className="g-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Chercher une entreprise')} aria-label={t('Chercher une entreprise')} />
          {legend.length > 0 && (
            <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto" role="group" aria-label={t('Colonnes de votre pipeline')}>
              {legend.map(({ id, label, tone, phase, count }) => (
                <button key={id} type="button" aria-pressed={column === id} onClick={() => setColumn(column === id ? null : id)} title={t('Ne montrer que {0}', label)} className={cn('flex max-w-full items-center gap-1.5 border-2 px-1.5 py-0.5 text-xs font-semibold', column === id ? 'border-(--g-ink) bg-white' : 'border-(--g-line) hover:bg-(--g-soft)')}>
                  <span aria-hidden className="grid size-4.5 shrink-0 place-items-center" style={{ background: css(TONE_COLORS[tone]) }}><PixelIcon id={PHASE_ICONS[phase]} className="size-4" /></span>
                  <span className="truncate">{label}</span> <span className="tabular-nums text-(--g-dim)">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {shown.length === 0 && <li className="py-6 text-center text-sm">{t('Aucun lieu ne correspond.')}</li>}
          {shown.slice(0, LISTED).map((s) => (
            <li key={s.key} onMouseEnter={() => setHovered(s.key)} onMouseLeave={() => setHovered(null)} className={cn('flex items-center gap-2 p-2', hovered === s.key && 'bg-(--g-soft)')}>
              <span aria-hidden className="grid size-8 shrink-0 place-items-center border-2 border-(--g-ink)" style={{ background: css(s.color) }}><PixelIcon id={s.icon} className="size-6" /></span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.name}</p><p className="truncate text-xs text-(--g-dim)">{s.hint}</p></div>
              {!s.locked && <>
              <button type="button" className="g-btn g-btn-small g-btn-icon !w-8" onClick={() => onGuide(s.target)} aria-label={t('Me guider vers {0}', s.name)} title={t('Me guider')}><MapPin /></button>
              <button type="button" className="g-btn g-btn-small g-btn-icon !w-8" onClick={() => onTravel(s.target)} aria-label={t('Prendre le bus vers {0}', s.name)} title={t('Prendre le bus')}><Bus /></button>
              </>}
            </li>
          ))}
          {shown.length > LISTED && <li className="py-3 text-center text-sm text-(--g-dim)">{t('Et {0} autres. Cherchez par nom.', shown.length - LISTED)}</li>}
        </ul>
      </div>
    </div>
  );
}

interface AtlasProps {
  engine: Engine;
  stops: readonly Stop[];
  shown: readonly Stop[];
  hovered: string | null;
  onHover: (key: string | null) => void;
  onTravel: (target: Target) => void;
}

/** Molette ou boutons pour approcher, glisser pour se déplacer. La liste voisine fait la même chose au clavier. */
function Atlas({ engine, stops, shown, hovered, onHover, onTravel }: AtlasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [me] = useState(() => engine.outside);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<{ x: number; z: number; scale: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const area = useMemo(() => areaOf(engine.terrain), [engine.terrain]);
  const fit = Math.min(size.width / area.w, size.height / area.d) || 1;
  // La ville entière quand elle tient ; sinon, les environs du renard.
  const start = useMemo(() => (area.w <= OPENING ? { x: area.x + area.w / 2, z: area.z + area.d / 2, scale: fit } : { x: me.x, z: me.z, scale: Math.max(fit, size.width / OPENING) }), [area, fit, me, size.width]);
  const { x, z, scale } = view ?? start;
  const lens = useMemo<Lens>(() => ({ x, z, scale, ...size }), [x, z, scale, size]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const look = (next: { x: number; z: number; scale: number }) => {
    const wide = Math.min(CLOSEST, Math.max(fit, next.scale));
    // On ne perd jamais la ville de vue.
    const hold = (v: number, from: number, length: number, seen: number) => (seen >= length ? from + length / 2 : Math.min(from + length - seen / 2, Math.max(from + seen / 2, v)));
    setView({ scale: wide, x: hold(next.x, area.x, area.w, size.width / wide), z: hold(next.z, area.z, area.d, size.height / wide) });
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
  }, []);
  useWindowKeydown((e) => {
    if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || !['+', '=', '-'].includes(e.key)) return;
    e.preventDefault();
    zoom(e.key === '-' ? 1 / STEP : STEP);
  });

  /** Côté d'une entreprise à l'écran : un point de loin, son icône de près. */
  const side = Math.min(26, Math.max(3, scale * 7));
  useEffect(() => {
    const element = canvas.current;
    const g = element?.getContext('2d');
    if (!element || !g || lens.width === 0) return;
    const ratio = window.devicePixelRatio;
    element.width = Math.round(lens.width * ratio);
    element.height = Math.round(lens.height * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintTown(g, engine, lens);
    if (scale > 1.6) paintStreets(g, engine.streets, lens, Math.min(13, 8 + scale * 1.2));
    const visible = new Set(shown);
    const inView = ([px, py]: [number, number]) => px > -30 && py > -30 && px < lens.width + 30 && py < lens.height + 30;
    const label = (text: string, px: number, py: number) => {
      g.font = "600 12px 'Inter Variable', sans-serif";
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = '#fff8ea';
      g.strokeText(text, px, py);
      g.fillStyle = '#2b3347';
      g.fillText(text, px, py);
    };
    for (const stop of stops) {
      if (stop.status === undefined) continue;
      const at = project(lens, stop.x, stop.z);
      if (!inView(at)) continue;
      g.globalAlpha = visible.has(stop) ? 1 : 0.18;
      paintBlock(g, css(stop.color), ...at, side, side > 8 ? 2 : 1);
      if (side >= 20) paintIcon(g, stop.icon, ...at, side / 15);
      if (scale > 6.5) label(stop.name.length > 22 ? `${stop.name.slice(0, 21)}…` : stop.name, at[0], at[1] + side / 2 + 13);
    }
    for (const stop of stops) {
      if (stop.status !== undefined) continue;
      const at = project(lens, stop.x, stop.z);
      g.globalAlpha = visible.has(stop) ? 1 : 0.35;
      paintBlock(g, css(stop.color), ...at, 28);
      paintIcon(g, stop.icon, ...at, 1.75);
    }
    g.globalAlpha = 1;
    const over = stops.find((s) => s.key === hovered);
    if (over) {
      const at = project(lens, over.x, over.z);
      const big = Math.max(side, over.status === undefined ? 28 : 18) + 8;
      paintBlock(g, css(over.color), ...at, big, 3);
      paintIcon(g, over.icon, ...at, big / 15);
      label(over.name, at[0], at[1] + big / 2 + 14);
    }
    const [px, py] = project(lens, me.x, me.z);
    g.save();
    g.translate(px, py);
    g.rotate(-me.yaw + Math.PI);
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(10, 10);
    g.lineTo(0, 4);
    g.lineTo(-10, 10);
    g.closePath();
    g.fillStyle = '#ff9440';
    g.lineWidth = 3;
    g.strokeStyle = '#2b3347';
    g.stroke();
    g.fill();
    g.restore();
  }, [engine, lens, stops, shown, hovered, me, scale, side]);

  const under = (e: { clientX: number; clientY: number }): Stop | null => {
    const rect = canvas.current!.getBoundingClientRect();
    const [mx, my] = [e.clientX - rect.left, e.clientY - rect.top];
    let best: Stop | null = null;
    let nearest = Infinity;
    for (const stop of shown) {
      const [px, py] = project(lens, stop.x, stop.z);
      const distance = Math.max(Math.abs(px - mx), Math.abs(py - my));
      const reach = (stop.status === undefined ? 28 : Math.max(side, 8)) / 2 + 2;
      if (distance > reach || distance >= nearest) continue;
      nearest = distance;
      best = stop;
    }
    return best;
  };

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-[#5eaac8] max-sm:max-h-[45%]">
      <canvas
        ref={canvas}
        aria-hidden
        className={cn('size-full touch-none', hovered ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, moved: 0 };
        }}
        onPointerMove={(e) => {
          const from = drag.current;
          if (!from) {
            const key = under(e)?.key ?? null;
            if (key !== hovered) onHover(key);
            return;
          }
          const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
          drag.current = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
          if (drag.current.moved > 4) look({ x: x - dx / scale, z: z - dy / scale, scale });
        }}
        onPointerUp={(e) => {
          const moved = drag.current?.moved ?? 0;
          drag.current = null;
          const stop = moved <= 4 ? under(e) : null;
          if (stop && !stop.locked) onTravel(stop.target);
        }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => { if (!drag.current) onHover(null); }}
      />
      <div className="absolute bottom-3 left-3 flex flex-col gap-1">
        <button type="button" className="g-btn g-btn-small g-btn-icon !w-9 !min-h-9" onClick={() => zoom(STEP)} disabled={scale >= CLOSEST} aria-label={t('Rapprocher')} title={t('Rapprocher (+)')}><Plus /></button>
        <button type="button" className="g-btn g-btn-small g-btn-icon !w-9 !min-h-9" onClick={() => zoom(1 / STEP)} disabled={scale <= fit * 1.001} aria-label={t('Éloigner')} title={t('Éloigner (-)')}><Minus /></button>
        <button type="button" className="g-btn g-btn-small g-btn-icon !w-9 !min-h-9" onClick={() => look({ x: me.x, z: me.z, scale: Math.max(scale, 3) })} aria-label={t('Me retrouver sur le plan')} title={t('Me retrouver sur le plan')}><LocateFixed /></button>
      </div>
    </div>
  );
}

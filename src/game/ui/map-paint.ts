import type { Company } from '../companies';
import { iconCells, iconSize, type IconId } from '../core/bitmap';
import type { Engine } from '../engine';
import { DECKS, ESPLANADE, KERB, PLAZA, POND, PORT, QUAYS, ROAD, doorstep, type Layout, type Rect } from '../world/layout';
import { TONE_COLORS } from '../world/tones';
import { reliefOf } from './map-relief';

export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
export const INK = '#2b3347';
export const PORT_MARK = { x: PORT.x - 6, z: PORT.z + 4 } as const;

/** Vue sur la ville : le point au milieu du dessin, et des pixels par mètre. */
export interface Lens {
  x: number;
  z: number;
  scale: number;
  width: number;
  height: number;
}
export const project = ({ x, z, scale, width, height }: Lens, px: number, pz: number): [number, number] => [(px - x) * scale + width / 2, (pz - z) * scale + height / 2];

/** Relief, rues, quais et pont : nets à toutes les échelles. */
export function paintTown(g: CanvasRenderingContext2D, engine: Pick<Engine, 'layout' | 'terrain'>, lens: Lens): void {
  const { layout } = engine;
  const { scale, width, height } = lens;
  const { area, canvas } = reliefOf(engine);
  g.fillStyle = '#5eaac8';
  g.fillRect(0, 0, width, height);
  g.imageSmoothingEnabled = true;
  g.drawImage(canvas, ...project(lens, area.x, area.z), area.w * scale, area.d * scale);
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
  g.fillStyle = engine.terrain.season === 'winter' ? '#cbe6f2' : '#80c8d6';
  for (const [x, z, r] of [[0, 0, 3.4], [POND.x, POND.z, POND.r]]) {
    const [px, py] = project(lens, x, z);
    g.beginPath();
    g.arc(px, py, r * scale, 0, Math.PI * 2);
    g.fill();
  }
}

/** Un nom écrit le long de sa rue, cerné pour se lire sur le plan. */
export function paintStreets(g: CanvasRenderingContext2D, streets: Engine['streets'], lens: Lens, size: number): void {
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
export function paintIcon(g: CanvasRenderingContext2D, icon: IconId, px: number, py: number, unit: number): void {
  const { width, height } = iconSize(icon);
  const cells = iconCells(icon);
  const [left, bottom] = [px - (width * unit) / 2, py + (height * unit) / 2];
  const edge = unit * 0.4;
  g.fillStyle = INK;
  for (const cell of cells) g.fillRect(left + cell.x * unit - edge, bottom - (cell.y + 1) * unit - edge, cell.length * unit + edge * 2, unit + edge * 2);
  for (const cell of cells) {
    g.fillStyle = css(cell.color);
    g.fillRect(left + cell.x * unit, bottom - (cell.y + 1) * unit, cell.length * unit + 0.4, unit + 0.4);
  }
}

export function paintBlock(g: CanvasRenderingContext2D, color: string, px: number, py: number, side: number, line = 2): void {
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.fillRect(px - side / 2, py - side / 2, side, side);
  g.strokeRect(px - side / 2, py - side / 2, side, side);
}

/** Le joueur : une flèche au milieu du repère, tournée comme lui. */
export function paintArrow(g: CanvasRenderingContext2D, [px, py]: readonly [number, number], yaw: number, { size, color, line }: { size: number; color: string; line: number }): void {
  g.save();
  g.translate(px, py);
  g.rotate(-yaw + Math.PI);
  g.beginPath();
  g.moveTo(0, -size * 1.35);
  g.lineTo(size, size);
  g.lineTo(0, size * 0.43);
  g.lineTo(-size, size);
  g.closePath();
  g.fillStyle = color;
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.stroke();
  g.fill();
  g.restore();
}

interface Mark {
  x: number;
  z: number;
  color: number;
}

export interface CompanyMark extends Mark {
  company: Company;
}

export function companyMarks(companies: readonly Company[], lots: Readonly<Record<string, number>>, layout: Layout): CompanyMark[] {
  const places = new Map(layout.lots.map((lot) => [lot.index, lot]));
  return companies.flatMap((company) => {
    const lot = places.get(lots[company.key]);
    return lot ? [{ ...doorstep(lot.x, lot.z, lot.yaw, -4.5), color: TONE_COLORS[company.tone], company }] : [];
  });
}

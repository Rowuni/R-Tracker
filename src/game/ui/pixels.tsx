import { useMemo } from 'react';
import { LINE_HEIGHT, iconCells, iconSize, measure, spell, type IconId } from '../core/bitmap';

const EDGE = 0.6;

/** Les mêmes dessins que dans la ville, à plat, avec un contour pour les parties claires. */
export function PixelIcon({ id, className }: { id: IconId; className?: string }) {
  const { width, height } = iconSize(id);
  const cells = useMemo(() => iconCells(id), [id]);
  const side = Math.max(width, height) + EDGE * 2;
  return (
    <svg viewBox={`${(width - side) / 2} ${(height - side) / 2} ${side} ${side}`} className={className} aria-hidden>
      {cells.map(({ x, y, length }) => <rect key={`${x}:${y}`} x={x - EDGE} y={height - 1 - y - EDGE} width={length + EDGE * 2} height={1 + EDGE * 2} fill="#2b3347" />)}
      <g shapeRendering="crispEdges">
      {cells.map(({ x, y, length, color }) => <rect key={`${x}:${y}`} x={x} y={height - 1 - y} width={length} height={1} fill={`#${color.toString(16).padStart(6, '0')}`} />)}
      </g>
    </svg>
  );
}

export function PixelText({ children, className }: { children: string; className?: string }) {
  const cells = useMemo(() => spell(children), [children]);
  const bar = (shift: number, fill: string) => cells.map(({ x, y, length }) => <rect key={`${shift}:${x}:${y}`} x={x} y={LINE_HEIGHT + 1 - y + shift} width={length} height={1} fill={fill} />);
  return (
    <svg viewBox={`-0.5 0 ${measure(children) + 1} ${LINE_HEIGHT + 4}`} className={className} shapeRendering="crispEdges" role="img" aria-label={children}>
      {bar(1, '#2b3347')}
      {bar(0, 'currentColor')}
    </svg>
  );
}

import type { IconId } from '../../core/bitmap';
import { PixelIcon } from '../pixels';

export interface Figure {
  icon: IconId;
  label: string;
  value: string;
  detail?: string;
}

/** Des chiffres à lire d'un coup d'œil. */
export const Figures = ({ figures }: { figures: readonly Figure[] }) => (
  <dl className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-3">
    {figures.map(({ icon, label, value, detail }) => (
      <div key={label} className="flex min-w-0 items-center gap-3 border-3 border-(--g-line) bg-white px-3 py-2.5">
        <PixelIcon id={icon} className="size-10 shrink-0" />
        <div className="min-w-0">
          <dt className="text-sm text-(--g-dim)">{label}</dt>
          <dd className="font-display text-2xl leading-tight font-bold">{value}</dd>
          {detail && <dd className="text-xs text-(--g-dim)">{detail}</dd>}
        </div>
      </div>
    ))}
  </dl>
);

export interface Bar {
  key: string;
  label: string;
  /** Longueur de la barre, comparée aux autres. */
  size: number;
  value: string;
  detail?: string;
  icon?: IconId;
}

/** Une barre par ligne, sa valeur écrite au bout. */
export function Bars({ bars, label }: { bars: readonly Bar[]; label: string }) {
  const max = Math.max(...bars.map(({ size }) => size), 1e-9);
  return (
    <ul aria-label={label} className="flex flex-1 flex-col justify-around gap-2.5 p-4">
      {bars.map(({ key, label: name, size, value, detail, icon }) => (
        <li key={key} className="flex items-center gap-3">
          {icon && <PixelIcon id={icon} className="size-7 shrink-0" />}
          <span className="w-32 shrink-0 text-sm leading-tight font-semibold">{name}</span>
          <span className="flex min-w-0 flex-1 items-center gap-2" title={detail && `${value}, ${detail}`}>
            <span aria-hidden className="h-4 shrink-0 bg-(--g-teal)" style={{ width: `calc((100% - 8.5rem) * ${size / max})`, minWidth: size > 0 ? 4 : 0 }} />
            <span className="text-sm leading-tight whitespace-nowrap"><strong>{value}</strong>{detail && <span className="block text-xs text-(--g-dim)">{detail}</span>}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

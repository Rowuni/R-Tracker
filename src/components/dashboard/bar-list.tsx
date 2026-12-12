import { cn } from '@/lib/cn';
import { useState } from 'react';
import { share } from '@/lib/chart';

interface BarItem {
  key: string;
  label: string;
  value: number;
}

interface BarListProps {
  items: readonly BarItem[];
  caption: string;
}

/** Barres horizontales classées, une seule couleur ; la valeur est affichée en bout de barre, sa part au survol. */
export function BarList({ items, caption }: BarListProps) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(...items.map((i) => i.value), 1);
  const sum = items.reduce((s, i) => s + i.value, 0);

  return (
    <figure aria-label={caption}>
      <ul className="space-y-2.5">
        {items.map((item) => {
          const active = hover === item.key;
          return (
            <li
              key={item.key}
              tabIndex={0}
              onPointerEnter={() => setHover(item.key)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(item.key)}
              onBlur={() => setHover(null)}
              className="grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={`${item.label} : ${item.value}`}
            >
              <span className="truncate text-sm text-fg" title={item.label}>{item.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={cn('h-2 rounded-r transition-opacity', item.value > 0 ? 'bg-accent' : 'bg-transparent', hover && !active && 'opacity-40')}
                  style={{ width: `calc((100% - 4.5rem) * ${item.value / max})`, minWidth: item.value > 0 ? 3 : 0 }}
                />
                <span className="shrink-0 text-xs text-fg tabular-nums">
                  <strong className="font-semibold">{item.value}</strong>
                  {active && <span className="ml-1.5 text-muted">{share(item.value, sum)} %</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

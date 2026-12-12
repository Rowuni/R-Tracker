import { cn } from '@/lib/cn';
import { Star } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { LOCALE, t } from '@/lib/i18n';

interface StarsProps {
  value: number;
  onChange?: (value: number) => void;
  size: 'xs' | 'md';
  className?: string;
}

const SIZES = { xs: 'size-3', md: 'size-5' } as const;
const LABELS = ['', t('Faible'), t('Modéré'), t('Intéressant'), t('Très intéressant'), t('Coup de cœur')];
const STAR_INDEXES = [1, 2, 3, 4, 5] as const;
const MIN = 1;
const MAX = 5;
const STEP = 0.5;

/** 3.5 → « 3,5 » en français, « 3.5 » en anglais ; 4 → « 4 ». */
function formatValue(n: number): string {
  return n.toLocaleString(LOCALE);
}

/** Part de l'étoile n (1-5) remplie pour une note donnée : 0, 0.5 ou 1. */
function fillOf(n: number, rating: number): number {
  return Math.min(1, Math.max(0, rating - (n - 1)));
}

interface StarIconProps {
  fill: number;
  iconClass: string;
  emptyClass: string;
}

/** Étoile vide, recouverte d'une étoile pleine tronquée selon `fill` (0 à 1). */
function StarIcon({ fill, iconClass, emptyClass }: StarIconProps) {
  return (
    <span className="relative inline-block">
      <Star className={cn(iconClass, 'fill-transparent', emptyClass)} />
      {fill > 0 && (
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
          <Star className={cn(iconClass, 'max-w-none shrink-0 fill-amber-400 text-amber-400')} />
        </span>
      )}
    </span>
  );
}

/** Note d'intérêt de 1 à 5 étoiles, par demi-étoile (lecture seule si onChange est absent). */
export function Stars({ value, onChange, size, className }: StarsProps) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  const icon = SIZES[size];

  if (!onChange) {
    return (
      <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={t('Intérêt : {0} sur 5', formatValue(value))}>
        {STAR_INDEXES.map((n) => (
          <StarIcon key={n} fill={fillOf(n, value)} iconClass={icon} emptyClass="text-line" />
        ))}
      </span>
    );
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    onChange(Math.min(MAX, Math.max(MIN, value + delta)));
  };

  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <div
        className="inline-flex items-center"
        role="radiogroup"
        aria-label={t('Intérêt')}
        onMouseLeave={() => setHover(null)}
        onKeyDown={handleKeyDown}
      >
        {STAR_INDEXES.map((n) => (
          <span key={n} className="relative rounded p-0.5 transition hover:scale-110">
            <StarIcon fill={fillOf(n, shown)} iconClass={icon} emptyClass="text-muted/40" />
            {[n - STEP, n].filter((half) => half >= MIN).map((half, i, halves) => (
              <button
                key={half}
                type="button"
                role="radio"
                aria-checked={value === half}
                aria-label={`${formatValue(half)} sur 5 — ${LABELS[Math.floor(half)]}`}
                tabIndex={value === half ? 0 : -1}
                onMouseEnter={() => setHover(half)}
                onFocus={() => setHover(null)}
                onClick={() => onChange(half)}
                className={cn(
                  'absolute inset-y-0 rounded-sm',
                  halves.length === 1 ? 'inset-x-0' : cn('w-1/2', i === 0 ? 'left-0' : 'right-0'),
                )}
              />
            ))}
          </span>
        ))}
      </div>
      <span className="text-xs text-muted">
        {formatValue(shown)} · {LABELS[Math.floor(shown)]}
      </span>
    </div>
  );
}

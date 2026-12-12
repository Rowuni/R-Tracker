import { IMPORTANCE_LEVELS, type Importance } from '@shared/profile';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { IMPORTANCE_LABELS } from '@/lib/labels';
interface ImportancePickerProps {
  /** Critère concerné, pour les lecteurs d'écran. */
  criterion: string;
  value: Importance;
  onChange: (value: Importance) => void;
}

/** Importance d'un critère : 0 à 3 crans remplis, avec le mot correspondant. */
export function ImportancePicker({ criterion, value, onChange }: ImportancePickerProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div role="radiogroup" aria-label={t('Importance : {0}', criterion)} className="flex gap-0.5">
        {IMPORTANCE_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={value === level}
            aria-label={IMPORTANCE_LABELS[level]}
            title={IMPORTANCE_LABELS[level]}
            onClick={() => onChange(level)}
            className="group flex h-7 w-6 items-center"
          >
            <span
              className={cn(
                'h-2 w-full rounded-full transition-colors',
                level === 0 && 'mx-auto w-2',
                level <= value && value > 0 ? 'bg-accent' : level === 0 && value === 0 ? 'bg-muted' : 'bg-line group-hover:bg-muted/50',
              )}
            />
          </button>
        ))}
      </div>
      <span className="w-24 text-xs font-medium text-muted">{IMPORTANCE_LABELS[value]}</span>
    </div>
  );
}

interface ChipsProps<T extends string> {
  label: string;
  options: readonly T[];
  labels: Readonly<Record<T, string>>;
  value: readonly T[];
  onChange: (value: T[]) => void;
}

/** Choix multiple par étiquettes. */
export function Chips<T extends string>({ label, options, labels, value, onChange }: ChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const checked = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={checked}
            onClick={() => onChange(checked ? value.filter((v) => v !== option) : [...value, option])}
            className={cn(
              'h-9 rounded-lg px-3 text-sm ring-1 transition-colors ring-inset',
              checked ? 'bg-accent font-medium text-accent-fg ring-accent' : 'bg-surface text-fg ring-line hover:bg-subtle',
            )}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}

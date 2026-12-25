import { cn } from '@/lib/cn';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

const ARROWS: Readonly<Record<string, { icon: LucideIcon; label: string }>> = {
  '←': { icon: ArrowLeft, label: t('Flèche gauche') },
  '→': { icon: ArrowRight, label: t('Flèche droite') },
  '↑': { icon: ArrowUp, label: t('Flèche haut') },
  '↓': { icon: ArrowDown, label: t('Flèche bas') },
};

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  const arrow = typeof children === 'string' ? ARROWS[children] : undefined;
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-subtle px-1',
        'font-sans text-[10px] font-medium text-muted',
        className,
      )}
      aria-label={arrow?.label}
    >
      {arrow ? <arrow.icon className="size-3" strokeWidth={2.5} aria-hidden /> : children}
    </kbd>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-4 animate-spin text-muted', className)} aria-label={t('Chargement')} />;
}

export function PageLoader({ className }: { className?: string }) {
  return <div className={cn('flex justify-center py-24', className)}><Spinner className="size-6" /></div>;
}

/** Largeur et marges communes à toutes les pages. */
export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">{children}</div>;
}

interface MeterProps {
  label: string;
  value: number;
  max: number;
  className?: string;
}

export function Meter({ label, value, max, className }: MeterProps) {
  const shown = Math.min(value, max);
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={shown} className={cn('h-1.5 bg-accent/15', className)}>
      <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(shown / max) * 100}%` }} />
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="mb-3 text-muted [&_svg]:size-6">{icon}</div>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  /** Repère pour la visite guidée. */
  tour?: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  label: string;
  /** « lg » : sur toute la largeur, pour des onglets à ne pas manquer. */
  size?: 'sm' | 'lg';
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'sm' }: SegmentedProps<T>) {
  return (
    <div role="tablist" aria-label={label} className={cn('rounded-lg bg-subtle', size === 'lg' ? 'flex gap-1 p-1' : 'inline-flex p-0.5')}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          data-tour={opt.tour}
          onClick={() => onChange(opt.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap transition',
            size === 'lg' ? 'h-10 flex-1 justify-center text-sm [&_svg]:size-4' : 'h-7 shrink-0 text-xs [&_svg]:size-3.5',
            value === opt.value ? 'bg-surface text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
          )}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Switch({ checked, onChange, label, description, disabled, className }: SwitchProps) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-4', disabled && 'cursor-not-allowed opacity-60', className)}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span className={cn('inline-block size-4 rounded-full bg-white shadow-sm transition-transform', checked ? 'translate-x-4.5' : 'translate-x-0.5')} />
      </button>
    </label>
  );
}

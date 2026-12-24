import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

export interface PageTab<T extends string> {
  value: T;
  label: string;
  detail: string;
  icon: LucideIcon;
  isNew?: boolean;
}

interface PageTabsProps<T extends string> {
  value: T;
  tabs: readonly PageTab<T>[];
  onChange: (value: T) => void;
  className?: string;
  /** Repère pour la visite guidée. */
  tour?: string;
}

/** Les vues d'une page, chacune avec ce qu'elle contient. */
export function PageTabs<T extends string>({ value, tabs, onChange, className, tour }: PageTabsProps<T>) {
  return (
    <div role="tablist" data-tour={tour} aria-label={t('Vue')} className={cn('mb-6 grid grid-cols-2 gap-1 rounded-2xl bg-subtle p-1', className)}>
      {tabs.map(({ value: tab, label, detail, icon: Icon, isNew }) => {
        const selected = value === tab;
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab)}
            className={cn(
              'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
              selected ? 'bg-surface shadow-sm ring-1 ring-line' : 'hover:bg-surface/60',
            )}
          >
            <span className={cn('hidden size-9 shrink-0 items-center justify-center rounded-lg sm:flex', selected ? 'bg-accent text-accent-fg' : 'bg-surface text-muted')}>
              <Icon className="size-4.5" />
            </span>
            <span className="min-w-0">
              <span className={cn('block text-sm font-medium', selected ? 'text-fg' : 'text-muted')}>{label}</span>
              <span className="hidden text-xs text-muted sm:block">{detail}</span>
            </span>
            {isNew && (
              <span className="absolute -top-2 right-2 rounded-full bg-accent px-1.5 text-[0.6875rem]/4.5 font-semibold text-accent-fg">{t('Nouveau')}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

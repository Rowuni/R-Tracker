import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

const VIEWS = ['profil', 'recherche', 'prompts', 'connexion'] as const;
export type View = (typeof VIEWS)[number];
export const isView = (value: string | null): value is View => VIEWS.some((v) => v === value);

const TABS: Readonly<Record<View, string>> = {
  profil: t('Mon profil'),
  recherche: t('Chercher des offres'),
  prompts: t('Prompts prêts à l’emploi'),
  connexion: t('Connecter une IA'),
};

interface ViewTabsProps {
  value: View;
  onChange: (view: View) => void;
  isNew: (view: View) => boolean;
}

export function ViewTabs({ value, onChange, isNew }: ViewTabsProps) {
  return (
    <div role="tablist" data-tour="assistant-tabs" aria-label={t('Vue')} className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-subtle p-1 lg:grid-cols-4">
      {VIEWS.map((view) => {
        const selected = value === view;
        return (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(view)}
            className={cn(
              'relative min-h-10 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              selected ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
            )}
          >
            {TABS[view]}
            {isNew(view) && (
              <span className="absolute -top-2 right-2 rounded-full bg-accent px-1.5 text-[0.6875rem]/4.5 font-semibold text-accent-fg">{t('Nouveau')}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

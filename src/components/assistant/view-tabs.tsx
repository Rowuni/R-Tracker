import { Cable, Rocket, ScrollText, UserRound, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

const VIEWS = ['profil', 'recherche', 'prompts', 'connexion'] as const;
export type View = (typeof VIEWS)[number];
export const isView = (value: string | null): value is View => VIEWS.some((v) => v === value);

const TABS: Readonly<Record<View, { label: string; detail: string; icon: LucideIcon }>> = {
  profil: { label: t('Mon profil'), detail: t('Ce que vous cherchez'), icon: UserRound },
  recherche: { label: t('Chercher des offres'), detail: t('Avec l’IA de votre choix'), icon: Rocket },
  prompts: { label: t('Prompts prêts à l’emploi'), detail: t('Candidature, entretien, relance'), icon: ScrollText },
  connexion: { label: t('Connecter une IA'), detail: t('Facultatif, avancé'), icon: Cable },
};

interface ViewTabsProps {
  value: View;
  onChange: (view: View) => void;
  isNew: (view: View) => boolean;
}

export function ViewTabs({ value, onChange, isNew }: ViewTabsProps) {
  return (
    <div role="tablist" data-tour="assistant-tabs" aria-label={t('Vue')} className="mb-6 grid grid-cols-2 gap-1 rounded-2xl bg-subtle p-1 lg:grid-cols-4">
      {VIEWS.map((view) => {
        const { label, detail, icon: Icon } = TABS[view];
        const selected = value === view;
        return (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(view)}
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
            {isNew(view) && (
              <span className="absolute -top-2 right-2 rounded-full bg-accent px-1.5 text-[0.6875rem]/4.5 font-semibold text-accent-fg">{t('Nouveau')}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

import { Cable, Rocket, ScrollText, UserRound } from 'lucide-react';
import { PageTabs, type PageTab } from '@/components/ui/page-tabs';
import { t } from '@/lib/i18n';

const VIEWS = ['profil', 'recherche', 'prompts', 'connexion'] as const;
export type View = (typeof VIEWS)[number];
export const isView = (value: string | null): value is View => VIEWS.some((v) => v === value);

const TABS: readonly PageTab<View>[] = [
  { value: 'profil', label: t('Mon profil'), detail: t('Ce que vous cherchez'), icon: UserRound },
  { value: 'recherche', label: t('Chercher des offres'), detail: t('Avec l’IA de votre choix'), icon: Rocket },
  { value: 'prompts', label: t('Prompts prêts à l’emploi'), detail: t('Candidature, entretien, relance'), icon: ScrollText },
  { value: 'connexion', label: t('Connecter une IA'), detail: t('Facultatif, avancé'), icon: Cable },
];

interface ViewTabsProps {
  value: View;
  onChange: (view: View) => void;
  isNew: (view: View) => boolean;
}

export function ViewTabs({ value, onChange, isNew }: ViewTabsProps) {
  return (
    <PageTabs
      value={value}
      tabs={TABS.map((tab) => ({ ...tab, isNew: isNew(tab.value) }))}
      onChange={onChange}
      tour="assistant-tabs"
      className="lg:grid-cols-4"
    />
  );
}

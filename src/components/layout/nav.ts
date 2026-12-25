import { Bot, ChartColumn, Inbox, Info, LayoutDashboard, Lightbulb, List, Settings, SquareKanban, Upload } from 'lucide-react';
import { t } from '@/lib/i18n';

export interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
}

export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: t('Suivre'),
    items: [
      { to: '/', label: t('Tableau de bord'), icon: LayoutDashboard },
      { to: '/pipeline', label: t('Pipeline'), icon: SquareKanban },
      { to: '/candidatures', label: t('Candidatures'), icon: List },
      { to: '/statistiques', label: t('Statistiques'), icon: ChartColumn },
    ],
  },
  {
    label: t('Trouver'),
    items: [
      { to: '/assistant', label: t('Recherche IA'), icon: Bot },
      { to: '/tri', label: t('Offres à trier'), icon: Inbox },
      { to: '/idees', label: t('Idées'), icon: Lightbulb },
      { to: '/import', label: t('Importer'), icon: Upload },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  to: '/parametres', label: t('Paramètres'), icon: Settings,
};

export const ABOUT_ITEM: NavItem = {
  to: '/a-propos', label: t('À propos'), icon: Info,
};

export const NAV_ITEMS: readonly NavItem[] = [...NAV_SECTIONS.flatMap((s) => s.items), SETTINGS_ITEM, ABOUT_ITEM];

import { ChartColumn, Inbox, Info, LayoutDashboard, Lightbulb, List, MessagesSquare, Settings, Sparkles, SquareKanban, Upload, Users } from 'lucide-react';
import { t } from '@/lib/i18n';

export interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  description: string;
}

export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: t('Suivre'),
    items: [
      { to: '/', label: t('Tableau de bord'), icon: LayoutDashboard, description: t('Ce qu’il y a à faire, et où vous en êtes') },
      { to: '/pipeline', label: t('Pipeline'), icon: SquareKanban, description: t('Vos candidatures, colonne par colonne') },
      { to: '/candidatures', label: t('Candidatures'), icon: List, description: t('Liste filtrable et actions groupées') },
      { to: '/statistiques', label: t('Statistiques'), icon: ChartColumn, description: t('Sources, délais de réponse, taux d’entretien') },
    ],
  },
  {
    label: t('Préparer'),
    items: [
      { to: '/contacts', label: t('Contacts'), icon: Users, description: t('Qui vous connaissez, et dans quelle entreprise') },
      { to: '/preparation', label: t('Préparation'), icon: MessagesSquare, description: t('Réponses à copier et questions déjà posées') },
    ],
  },
  {
    label: t('Trouver'),
    items: [
      { to: '/assistant', label: t('Recherche IA'), icon: Sparkles, description: t('Faire chercher des offres par une IA') },
      { to: '/tri', label: t('Offres à trier'), icon: Inbox, description: t('Garder ou écarter chaque offre reçue, au clavier') },
      { to: '/idees', label: t('Idées'), icon: Lightbulb, description: t('Entreprises repérées à creuser') },
      { to: '/import', label: t('Importer'), icon: Upload, description: t('Excel, CSV, JSON ou copier-coller') },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  to: '/parametres', label: t('Paramètres'), icon: Settings, description: t('Rappels, sauvegarde, thème'),
};

export const ABOUT_ITEM: NavItem = {
  to: '/a-propos', label: t('À propos'), icon: Info, description: t('Version, mises à jour, licence et contact'),
};

export const NAV_ITEMS: readonly NavItem[] = [...NAV_SECTIONS.flatMap((s) => s.items), SETTINGS_ITEM, ABOUT_ITEM];

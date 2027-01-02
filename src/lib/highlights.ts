import { ArrowUpDown, ClipboardList, Palette, Send, Settings, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { Tone } from '@/lib/tones';

/** Version « x.y » décrite ci-dessous : une version corrective ne change pas la liste. */
export const HIGHLIGHTS_VERSION = '3.2';

interface Highlight {
  icon: LucideIcon;
  tone: Tone;
  title: string;
  /** Ce que le titre ne dit pas. */
  detail: string;
  to: string;
}

/** L'essentiel du CHANGELOG, affiché dans À propos. À réécrire à chaque version x.y.0. */
export const HIGHLIGHTS: readonly Highlight[] = [
  { icon: ClipboardList, tone: 'blue', title: t('Un relevé de vos démarches pour France Travail'), detail: t('En PDF, sur la période de votre choix.'), to: '/import?vue=export' },
  { icon: Send, tone: 'orange', title: t('Les candidatures à envoyer, sur le tableau de bord'), detail: t('La plus urgente d’abord.'), to: '/' },
  { icon: ArrowUpDown, tone: 'teal', title: t('L’import et l’export réunis sur une page'), detail: t('Un onglet pour chacun.'), to: '/import' },
  { icon: Settings, tone: 'violet', title: t('Tous les réglages sur une seule page'), detail: t('Avec un calendrier des jours sauvegardés.'), to: '/parametres' },
  { icon: Palette, tone: 'pink', title: t('Dix couleurs de plus'), detail: t('Dont Nuit, Sauge, Lavande et Bordeaux.'), to: '/parametres#apparence' },
];

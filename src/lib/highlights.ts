import { t } from '@/lib/i18n';

/** Version « x.y » décrite ci-dessous : une version corrective ne change pas la liste. */
export const HIGHLIGHTS_VERSION = '3.2';

/** L'essentiel du CHANGELOG, affiché dans À propos. À réécrire à chaque version x.y.0. */
export const HIGHLIGHTS: readonly { label: string; to: string }[] = [
  { label: t('Un relevé de vos démarches pour France Travail'), to: '/import?vue=export' },
  { label: t('Les candidatures à envoyer, sur le tableau de bord'), to: '/' },
  { label: t('L’import et l’export réunis sur une page'), to: '/import' },
  { label: t('Tous les réglages sur une seule page'), to: '/parametres' },
  { label: t('Dix couleurs de plus'), to: '/parametres#apparence' },
];

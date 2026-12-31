import { t } from '@/lib/i18n';

/** Histoire affichée dans À propos, un texte par paragraphe. La traduction est dans shared/i18n-en.ts. */
export const STORY: readonly string[] = [
  t('R-Tracker s’est d’abord appelé Stage Tracker. Il servait déjà à suivre des candidatures, dans un fichier gardé sur l’ordinateur.'),
  t('En décembre 2026, il change de nom et devient public. Le mot « stage » était trop étroit pour un outil qui suit aussi les alternances et les CDI.'),
  t('Depuis, il est devenu une application à part entière, mais le principe n’a pas bougé : c’est gratuit, sans compte ni publicité, et vos candidatures sont enregistrées chez vous.'),
  t('R-Tracker est développé par Rowuni. Son code est public, et chacun peut signaler un problème ou proposer une idée.'),
];

export interface Milestone {
  version: string;
  title: string;
  detail: string;
}

/** Les grandes étapes seulement : le détail de chaque version est dans CHANGELOG.md. */
export const MILESTONES: readonly Milestone[] = [
  { version: '1.0', title: t('Stage Tracker'), detail: t('Le premier suivi, sous un autre nom.') },
  { version: '2.0', title: t('R-Tracker devient public'), detail: t('Avec la recherche d’offres par IA et l’extension de navigateur.') },
  { version: '3.0', title: t('Une vraie application'), detail: t('À installer sur Windows, macOS et Linux, avec sa propre fenêtre.') },
  { version: '3.1', title: t('Des données mieux protégées'), detail: t('Une IA connectée ne modifie votre suivi qu’avec votre accord.') },
];

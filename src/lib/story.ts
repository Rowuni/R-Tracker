import { t } from '@/lib/i18n';
import type { Tone } from '@/lib/tones';

export interface Milestone {
  version: string;
  tone: Tone;
  title: string;
  detail: string;
}

export const MILESTONES: readonly Milestone[] = [
  { version: '0.1', tone: 'sky', title: t('Tracker personnel'), detail: t('En cherchant à suivre mes propres candidatures pour ma recherche de stage, je n\'ai trouvé aucun outil simple et rapide à installer pour faire ça. J\'ai donc créé un outil simple de pipeline et d\'import des offres que mon IA me trouvait.') },
  { version: '1.0', tone: 'teal', title: t('Stage Tracker'), detail: t('Lorsqu\'un ami a vu mon pipeline, il a voulu également tester mon application. Je l\'ai donc rendue disponible de manière privée pour lui. Après l\'avoir bien utilisée, il m\'a conseillé de la sortir publiquement car cela pourrait être très utile à beaucoup de personnes.') },
  { version: '2.0', tone: 'emerald', title: t('R-Tracker devient public'), detail: t('Après y avoir réfléchi, c\'est vrai que mon problème et le besoin que j\'avais eu étaient quelque chose de très courant quand on recherche un travail. Alors j\'ai ajouté des fonctionnalités pour simplifier la manière de faire des recherches, avec le profil et les prompts générés automatiquement, et j\'ai rendu l\'application disponible à quelques amis. Aussi, j\'ai changé le nom pour ne plus se limiter à la recherche de stage.') },
  { version: '3.0', tone: 'orange', title: t('Une vraie application'), detail: t('Au début, c\'était simplement une application dans un navigateur, mais il fallait en faire une vraie application de bureau. La version 3.0 est le gros tournant du R-Tracker. En devenant une vraie application de bureau, j\'ai eu plein de nouvelles idées à ajouter pour simplifier la vie de ceux qui cherchent un travail. J\'ai connu les recherches d\'emploi pendant des heures et des heures sans IA pour ne jamais avoir de retour. C\'est pourquoi j\'ai conçu cette application dans le but que ceux qui n\'ont jamais connu ça puissent ne jamais le connaître. Avec les statistiques, on peut analyser facilement les meilleurs taux de réponse par domaine pour mieux orienter ses recherches par exemple. Avec les prompts suivant votre profil et ceux tout prêts, vous pouvez gagner énormément de temps et vous concentrer sur ce qui est le plus important. Parcourir des dizaines de sites pour ne retenir que quelques offres au bout d\'une heure, c\'est loin d\'être passionnant.') },
  { version: '4.0', tone: 'violet', title: t('??? - Date de sortie prévue début 2027'), detail: t('C\'est en cours de développement, et j\'y passe beaucoup de temps, mais ce sera la plus grosse mise à jour du R-Tracker depuis sa création, alors qu\'elle ne contiendra qu\'une seule fonctionnalité. Si vous cherchez dans le dépôt sur GitHub, vous pouvez trouver ce que c\'est, ce n\'est pas un secret extrêmement protégé. Tout ce que je peux vous dire, c\'est que cette fonctionnalité sera activable ou pas dans les paramètres, selon vos préférences, et que le but est de rendre la recherche d\'emploi bien plus intéressante que de simplement lire des offres pour les classer dans un pipeline.') },
];

export const CLOSING = t('Toute cette application a été développée par Rowuni. Je tiens à remercier énormément les testeurs pour leurs retours très utiles ainsi que leurs idées, à [Placeholder] pour m\'avoir lancé sur l\'idée et à vous tous d\'utiliser le R-Tracker.');

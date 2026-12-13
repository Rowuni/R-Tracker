import type { ReactNode } from 'react';
import type { PipelineColumn } from '@shared/pipeline';
import type { Application } from '@shared/schema';
import { NEW_APPLICATION } from '@/hooks/use-sheet';
import { Kbd } from '../ui/misc';
import { t, tx } from '@/lib/i18n';

/** Ce que la visite sait de l'application, pour décider si une étape est faite. */
export interface TourContext {
  pathname: string;
  /** Fiche ouverte (?app=…), « new » pour une création. */
  sheet: string | null;
  /** Candidature créée pendant la visite. */
  created: Application | undefined;
  /** Le champ Entreprise de la fiche contient du texte. */
  companyTyped: boolean;
  /** La candidature créée a quitté « À trier » pendant l'étape du tri. */
  triaged: boolean;
  inbox: PipelineColumn;
  /** L'élément visé est à l'écran. */
  targetFound: boolean;
}

/** Ce qu'un bouton de secours de la bulle peut faire. */
export interface TourTools {
  openNew: () => void;
  navigate: (to: string) => void;
  moveToInbox: (id: string) => void;
}

export interface TourStep {
  id: string;
  title: string;
  body: ReactNode | ((ctx: TourContext) => ReactNode);
  /** Page affichée d'office pendant l'étape. */
  route?: string;
  /** Élément mis en lumière (sélecteur CSS) ; sans lui, la bulle s'affiche au centre. */
  target?: string | ((ctx: TourContext) => string);
  /** Grand élément : sans place autour, la bulle se pose dans son coin plutôt que sur ses boutons. */
  placeInside?: boolean;
  /** Élément où cliquer : il bat pour attirer l'œil. */
  emphasis?: boolean;
  /** Étape dans la fiche : revenir dessus rouvre la candidature créée. */
  inSheet?: boolean;
  /** Étape à faire soi-même : la visite continue seule une fois l'action faite. */
  action?: { hint: string | ((ctx: TourContext) => string); done: (ctx: TourContext) => boolean };
  /** Bouton de secours, quand l'action ne peut pas se faire telle quelle. */
  fix?: { label: (ctx: TourContext) => string; when: (ctx: TourContext) => boolean; run: (ctx: TourContext, tools: TourTools) => void };
}

const strong = (text: ReactNode) => <strong className="text-fg">{text}</strong>;

/** Faire cliquer un lien du menu ; sans menu visible (petit écran), un bouton ouvre la page. */
function linkStep(id: string, to: string, label: string, title: string, body: ReactNode): TourStep {
  return {
    id,
    title,
    body,
    target: `[data-tour="nav"] a[href="${to}"]`,
    emphasis: true,
    action: { hint: t('Cliquez sur « {0} » dans le menu.', label), done: (ctx) => ctx.pathname === to },
    fix: { label: () => t('Ouvrir « {0} »', label), when: (ctx) => !ctx.targetFound && ctx.pathname !== to, run: (_, tools) => tools.navigate(to) },
  };
}

export const STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    title: t('Bienvenue dans R-Tracker'),
    body: (
      <>
        <p>{t('R-Tracker vous accompagne de la recherche d’offres jusqu’à la réponse de l’entreprise. Cette visite vous montre où cliquer, et vous fait créer puis trier votre première candidature.')}</p>
        <p>{t('Elle dure environ cinq minutes. Vous pouvez la quitter à tout moment, et la relancer depuis le tableau de bord.')}</p>
      </>
    ),
  },
  {
    id: 'dashboard',
    title: t('Le tableau de bord'),
    route: '/',
    target: '[data-tour="dashboard"]',
    body: (
      <>
        <p>{t('Votre point de départ chaque jour : les candidatures à relancer, les entretiens à venir et vos objectifs de la semaine.')}</p>
        <p>{t('Il se remplit au fil de vos candidatures. Une candidature restée sans réponse quelques jours y apparaît dans les relances.')}</p>
      </>
    ),
  },
  {
    id: 'menu',
    title: t('Le menu'),
    route: '/',
    target: '[data-tour="nav"]',
    body: (
      <>
        <p>{tx('{0} : le tableau de bord, le pipeline de vos candidatures, leur liste et vos statistiques.', strong(t('Suivre')))}</p>
        <p>{tx('{0} : faire chercher des offres par une IA, trier celles reçues, noter des idées d’entreprises, importer un ancien suivi.', strong(t('Trouver')))}</p>
      </>
    ),
  },
  {
    id: 'create',
    title: t('Créez votre première candidature'),
    target: '[data-tour="new-application"]',
    emphasis: true,
    body: <p>{tx('Cliquez sur {0}. Raccourci : la touche {1}, depuis n’importe quelle page.', strong(t('Nouvelle candidature')), <Kbd>N</Kbd>)}</p>,
    action: { hint: t('Cliquez sur « Nouvelle candidature » pour continuer.'), done: (ctx) => ctx.sheet === NEW_APPLICATION || ctx.created !== undefined },
  },
  {
    id: 'company',
    title: t('L’entreprise'),
    target: '#f-company',
    inSheet: true,
    body: <p>{t('C’est le seul champ obligatoire. Tapez le nom d’une entreprise qui vous intéresse.')}</p>,
    action: { hint: t('Tapez le nom de l’entreprise pour continuer.'), done: (ctx) => ctx.companyTyped || ctx.created !== undefined },
    fix: { label: () => t('Rouvrir le formulaire'), when: (ctx) => ctx.sheet === null && !ctx.created, run: (_, tools) => tools.openNew() },
  },
  {
    id: 'form',
    title: t('Le reste de la fiche'),
    target: '[data-tour="sheet"]',
    inSheet: true,
    body: (ctx) => (
      <>
        <p>{t('Tout le reste est facultatif, et se complète quand vous voulez :')}</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>{tx('{0} : le poste, le lien de l’annonce, le lieu, la rémunération, les dates.', strong(t('Offre')))}</li>
          <li>{tx('{0} : la colonne du pipeline où la ranger. Laissez « {1} » pour la trier tout à l’heure.', strong(t('Statut')), ctx.inbox.label)}</li>
          <li>{tx('{0} : de 1 à 5 étoiles, selon votre envie.', strong(t('Intérêt')))}</li>
          <li>{tx('{0} : la date d’envoi, la prochaine action, des étiquettes et la personne à contacter.', strong(t('Suivi et contact')))}</li>
        </ul>
        <p>{tx('Puis cliquez sur {0}, en bas du panneau.', strong(t('Créer')))}</p>
      </>
    ),
    action: { hint: t('Créez la candidature pour continuer.'), done: (ctx) => ctx.created !== undefined },
    fix: { label: () => t('Rouvrir le formulaire'), when: (ctx) => ctx.sheet === null && !ctx.created, run: (_, tools) => tools.openNew() },
  },
  linkStep('open-pipeline', '/pipeline', t('Pipeline'), t('Ouvrez le pipeline'), <p>{t('Le pipeline range vos candidatures en colonnes, une par étape.')}</p>),
  {
    id: 'pipeline',
    title: t('Votre candidature'),
    route: '/pipeline',
    target: (ctx) => (ctx.created ? `[data-tour="board"] [data-app="${ctx.created.id}"]` : '[data-tour="board"] [data-tour="card"]'),
    body: (
      <>
        <p>{t('La voici. Chaque colonne est une étape, de l’offre repérée à la réponse de l’entreprise.')}</p>
        <p>{tx('{0} quand vous avancez : vers « Postulée » une fois la candidature envoyée, la date se remplit toute seule. Cliquez sur une carte pour rouvrir sa fiche.', strong(t('Glissez la carte')))}</p>
      </>
    ),
  },
  {
    id: 'columns',
    title: t('Des colonnes à votre image'),
    route: '/pipeline',
    target: '[data-tour="new-column"]',
    body: <p>{t('Ajoutez une étape propre à votre recherche (test technique, étude de cas…). Le menu de chaque colonne permet aussi de la renommer, la recolorer ou la supprimer.')}</p>,
  },
  linkStep('open-assistant', '/assistant', t('Recherche IA'), t('Ouvrez la Recherche IA'), <p>{t('C’est ici qu’une IA cherche des offres pour vous.')}</p>),
  {
    id: 'assistant',
    title: t('Trouver des offres avec une IA'),
    route: '/assistant',
    target: '[data-tour="assistant-tabs"]',
    body: (
      <>
        <p>{tx('Dans {0}, décrivez une fois ce que vous cherchez : métier, lieu, dates, et l’importance de chaque critère.', strong(t('Mon profil')))}</p>
        <p>{tx('Puis, dans {0}, faites chercher des offres par l’IA de votre choix : il suffit de copier un prompt et d’importer la réponse.', strong(t('Chercher des offres')))}</p>
      </>
    ),
  },
  linkStep(
    'open-triage', '/tri', t('Offres à trier'), t('Ouvrez les offres à trier'),
    <p>{t('Les offres trouvées par une IA, l’extension ou un import arrivent ici. Le nombre à côté du lien indique combien attendent.')}</p>,
  ),
  {
    id: 'triage',
    title: t('Triez votre offre'),
    route: '/tri',
    target: '[data-tour="triage"]',
    placeInside: true,
    body: (
      <>
        <p>{t('Décidez de chaque offre au clavier, ou avec les boutons :')}</p>
        <ul className="space-y-1">
          <li>{tx('{0} à postuler, {1} à garder en idée', <Kbd>→</Kbd>, <Kbd>↑</Kbd>)}</li>
          <li>{tx('{0} écarter, {1} décider plus tard', <Kbd>←</Kbd>, <Kbd>↓</Kbd>)}</li>
          <li>{tx('{0} à {1} noter, {2} annuler la dernière décision', <Kbd>1</Kbd>, <Kbd>5</Kbd>, <Kbd>Z</Kbd>)}</li>
        </ul>
      </>
    ),
    action: {
      hint: (ctx) => {
        if (!ctx.created) return t('Aucune candidature créée pendant la visite : passez cette étape.');
        if (ctx.created.status !== ctx.inbox.id && !ctx.triaged) return t('« {0} » n’est pas dans « {1} ».', ctx.created.company, ctx.inbox.label);
        return t('Décidez de « {0} » pour continuer.', ctx.created.company);
      },
      done: (ctx) => ctx.triaged,
    },
    fix: {
      label: (ctx) => t('La mettre dans « {0} »', ctx.inbox.label),
      when: (ctx) => ctx.created !== undefined && ctx.created.status !== ctx.inbox.id && !ctx.triaged,
      run: (ctx, tools) => ctx.created && tools.moveToInbox(ctx.created.id),
    },
  },
  linkStep('open-settings', '/parametres', t('Paramètres'), t('Ouvrez les paramètres'), <p>{t('Quelques réglages adaptent R-Tracker à votre recherche.')}</p>),
  {
    id: 'settings-tracking',
    title: t('Paramètres : suivi et objectifs'),
    route: '/parametres',
    target: '#suivi',
    body: (
      <>
        <p>{tx('{0} : après combien de jours sans réponse une candidature est à relancer.', strong(t('Délai avant relance')))}</p>
        <p>{tx('{0} : combien de candidatures envoyer et d’offres trier chaque semaine. Le tableau de bord suit votre avancée ; 0 désactive un objectif.', strong(t('Objectifs')))}</p>
      </>
    ),
  },
  {
    id: 'settings-appearance',
    title: t('Paramètres : apparence'),
    route: '/parametres',
    target: '#apparence',
    body: <p>{t('Dix couleurs, un thème clair ou sombre, et la langue de l’interface (français ou anglais). Ces choix sont propres à ce navigateur.')}</p>,
  },
  {
    id: 'settings-date-format',
    title: t('Paramètres : format des dates'),
    route: '/parametres',
    target: '[data-tour="date-format"]',
    body: <p>{t('Les dates se saisissent par défaut au format AAAA/MM/JJ, le seul où le jour et le mois ne se confondent jamais. Choisissez ici JJ/MM/AAAA ou MM/JJ/AAAA si vous préférez.')}</p>,
  },
  {
    id: 'settings-backups',
    title: t('Paramètres : sauvegardes'),
    route: '/parametres',
    target: '#sauvegardes',
    body: (
      <>
        <p>{t('Vos données restent sur cet ordinateur. Une copie est faite automatiquement chaque jour où vous les modifiez.')}</p>
        <p>{t('Choisissez un dossier synchronisé (OneDrive, Dropbox…) pour les retrouver sur un autre ordinateur ou après une panne.')}</p>
      </>
    ),
  },
  {
    id: 'settings-notifications',
    title: t('Paramètres : notifications'),
    route: '/parametres',
    target: '#notifications',
    body: <p>{t('Un récapitulatif chaque matin et un rappel une heure avant un entretien, tant que R-Tracker tourne. Il peut se lancer tout seul à l’ouverture de votre session.')}</p>,
  },
  {
    id: 'searches',
    title: t('Plusieurs recherches'),
    target: '[data-tour="searches"]',
    body: <p>{t('Un stage cette année, un premier emploi l’an prochain ? Chaque recherche a ses candidatures, son profil et ses statistiques. Une recherche terminée s’archive, sans rien perdre.')}</p>,
  },
  {
    id: 'command',
    title: t('Tout retrouver'),
    target: '[data-tour="command"]',
    body: <p>{tx('{0} ouvre la recherche : une entreprise, une page ou une action, en quelques lettres.', <><Kbd>{t('Ctrl')}</Kbd> <Kbd>K</Kbd></>)}</p>,
  },
  {
    id: 'end',
    title: t('C’est à vous'),
    body: (
      <>
        <p>{t('Vous connaissez l’essentiel. Prochaine étape conseillée : décrire votre recherche dans Recherche IA, pour recevoir vos premières offres.')}</p>
        <p>{t('Cette visite reste accessible depuis le tableau de bord, la page À propos, ou avec Ctrl K.')}</p>
      </>
    ),
  },
];

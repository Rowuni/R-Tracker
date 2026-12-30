import type { StopId } from '../world/buses';
import type { Progress } from '@shared/progress';
import { t } from '@/lib/i18n';
import { pluralize } from '@/lib/format';
import { type Company } from '../companies';
import type { IconId } from '../core/bitmap';
import type { ServiceId } from '../models/buildings';
import type { CoatId, HatId, ScarfId } from '../models/characters';
import { HAT_RULES, WARES, type TimeMode, type WareId } from '../save';
import type { Quest, QuestId, Target } from '../quests';
import { DUCKLINGS } from '../quests';
import type { Action, NpcId, PanelId, Place } from '../world/zone';

/** Nom propre : le même dans toutes les langues. */
export const TOWN = 'R-Tracker City';

export const SERVICE_NAMES: Readonly<Record<ServiceId, string>> = {
  home: t('Chez moi'),
  center: t('Centre d’emploi'),
  hall: t('Mairie'),
  post: t('La Poste'),
  cafe: t('Café des Entretiens'),
  workshop: t('Atelier'),
};

export const SERVICE_HINTS: Readonly<Record<ServiceId, string>> = {
  home: t('Pipeline, liste des candidatures, garde-robe'),
  center: t('Recherche à la main ou par une IA, offres à trier et à envoyer'),
  hall: t('Niveau, succès et statistiques'),
  post: t('Relances à envoyer'),
  cafe: t('S’entraîner aux questions d’entretien'),
  workshop: t('Paramètres de R-Tracker'),
};
export const PORT_NAME = t('Port');
export const PORT_HINT = t('Importer, exporter, sauvegarder');
export const MARKET_NAME = t('Marché de Châtaigne');
export const MARKET_HINT = t('Des tenues et des fusées contre vos raisins');
export const FAR_NAME = t('Île des Dossiers classés');

export const FAR_HINT = t('Entreprises sans candidature en cours, camp au bord de l’eau');
export const STOPS: Readonly<Record<StopId, { name: string; hint: string; icon: IconId }>> = {
  hall: { name: t('Grand-place'), hint: t('Mairie, café et Poste'), icon: 'hall' },
  center: { name: SERVICE_NAMES.center, hint: SERVICE_HINTS.center, icon: 'center' },
  home: { name: SERVICE_NAMES.home, hint: SERVICE_HINTS.home, icon: 'home' },
  beach: { name: t('Plage'), hint: t('Du sable, des parasols, rien à faire'), icon: 'beach' },
  pier: { name: t('Jetée'), hint: t('Grande roue, glaces et voiliers'), icon: 'wheel' },
  port: { name: PORT_NAME, hint: PORT_HINT, icon: 'port' },
  far: { name: FAR_NAME, hint: FAR_HINT, icon: 'folder' },
};

export const FAR_CLOSED = t('Ouvre à la première candidature refusée ou abandonnée');

export const PANEL_NAMES: Readonly<Record<PanelId, string>> = {
  pipeline: t('Pipeline'),
  list: t('Candidatures'),
  dashboard: t('Tableau de bord'),
  wardrobe: t('Garde-robe'),
  browser: t('Navigateur'),
  triage: t('Offres à trier'),
  ready: t('Prêtes à envoyer'),
  assistant: t('Recherche IA'),
  new: t('Nouvelle candidature'),
  shop: t('Marché aux raisins'),
  stats: t('Statistiques'),
  trophies: t('Succès'),
  post: t('Guichet des relances'),
  import: t('Importer / Exporter'),
  export: t('Exporter'),
  backup: t('Sauvegardes'),
  settings: t('Paramètres'),
  about: t('À propos'),
  training: t('Entraînement'),
};

export const placeIcon = (place: Place): IconId => ('service' in place ? place.service : 'folder');

export const placeName = (place: Place, companies: readonly Company[]): string =>
  'service' in place ? SERVICE_NAMES[place.service] : companies.find((c) => c.key === place.company)?.name ?? '';

export function targetName(target: Target, companies: readonly Company[]): string {
  if (!('spot' in target)) return placeName(target, companies);
  return { port: PORT_NAME, far: FAR_NAME, market: MARKET_NAME }[target.spot];
}

export function promptFor(action: Action, companies: readonly Company[], titleOf: (id: string) => string, labelOf: (status: string) => string): string {
  switch (action.type) {
    case 'enter': {
      const { place } = action;
      const company = 'company' in place ? companies.find((c) => c.key === place.company) : undefined;
      return company ? t('Entrer chez {0} ({1})', company.name, labelOf(company.status)) : t('Entrer, {0}', placeName(place, companies));
    }
    case 'leave': return t('Sortir');
    case 'panel': return PANEL_NAMES[action.panel];
    case 'talk': return t('Parler');
    case 'reception': return t('Parler à l’accueil');
    case 'application': return t('Ouvrir le dossier {0}', titleOf(action.id));
    case 'plot': case 'bridge': return t('Lire la pancarte');
    case 'duckling': return t('Recueillir le caneton');
    case 'sleep': return t('Faire une sieste');
    case 'bus': return t('Prendre le bus');
    case 'drive': return action.bike ? t('Enfourcher le vélo') : t('Prendre le volant');
    case 'garage': return action.riding ? (action.stored ? t('Échanger avec celui du garage') : t('Ranger au garage')) : action.stored ? t('Sortir du garage') : t('Garage vide');
  }
}

export function questTitle(quest: Quest): string {
  switch (quest.id) {
    case 'first': return t('Trouver une première offre');
    case 'follow-up': return quest.count === 1 ? t('Relancer {0}', quest.company) : t('Relancer {0} et {1}', quest.company, pluralize(quest.count - 1, 'autre'));
    case 'apply': return t('Postuler chez {0}', quest.company);
    case 'triage': return t('Trier {0}', pluralize(quest.count, 'offre'));
    case 'interview': return t('Préparer l’entretien chez {0}', quest.company);
    case 'week': return t('{0} candidatures sur {1} cette semaine', quest.count, quest.goal);
    case 'ducklings': return t('{0} canetons retrouvés sur {1}', quest.count, quest.goal);
  }
}

/** Où l'entreprise range un dossier : sur un bureau, ou à l'accueil. */
export type Folder = 'current' | 'rejected' | 'abandoned';

export const FOLDER_NAMES: Readonly<Record<Folder, string>> = {
  current: t('Dossiers'),
  rejected: t('Dossiers refusés'),
  abandoned: t('Dossiers abandonnés'),
};

export interface Choice {
  label: string;
  do: { panel: PanelId } | { guide: Target } | { track: QuestId } | { company: string; id?: string; folder?: Folder } | { gift: true } | { skip: true } | null;
}
export interface Dialogue {
  name: string;
  lines: readonly string[];
  choices: readonly Choice[];
}

interface DialogueContext {
  companies: readonly Company[];
  quests: readonly Quest[];
  progress: Progress | null;
  waiting: number;
  ready: number;
  due: number;
  grapes: number;
  ducklings: number;
  gift: boolean;
  applications: number;
  purse: number;
  /** Nom des touches du plan, du flair et de la vue. */
  keys: { map: string; sniff: string; view: string };
}

const BYE: Choice = { label: t('À bientôt'), do: null };

const villagers = ({ map, sniff, view }: DialogueContext['keys']) => [
  { name: t('Noisette'), line: t('Chaque rue porte le nom d’une ville ou d’un quartier. Ajoutez une candidature, et l’entreprise s’installe dans la bonne. Hier encore, celle-ci était déserte !') },
  { name: t('Moustache'), line: t('J’ai vu un caneton du côté de l’étang. Et un autre tout au bout de la jetée, je crois.') },
  { name: t('Têtard'), line: t('Un renard, ça nage très bien ! Sautez dans l’étang, un vieux sage y prend son bain.') },
  { name: t('Gros-Pull'), line: t('Un refus n’est pas une porte fermée, c’est une réponse. Beaucoup n’en envoient même pas.') },
  { name: t('Réglisse'), line: t('Relancer au bout de dix jours, c’est normal. Le guichet est à la Poste.') },
  { name: t('Glaçon'), line: t('Il y a quinze grappes de raisin cachées en ville, chaque jour ailleurs. Appuyez sur {0} pour flairer la plus proche, puis filez au marché !', sniff) },
  { name: t('Clochette'), line: t('Levez le museau, la pancarte au-dessus d’une entreprise dit où en est la candidature. Deux personnes à une table ? Un entretien !') },
  { name: t('Caramel'), line: t('Avant un entretien, je passe toujours au café. Mochi pose de très bonnes questions.') },
  { name: t('Papi Miel'), line: t('Il paraît que la mairie tire un feu d’artifice quand quelqu’un accepte une offre. Vivement la vôtre.') },
  { name: t('Rainette'), line: t('Appuyez sur {0} pour ouvrir le plan, on peut prendre le bus vers n’importe quelle entreprise. Et sur {1} pour tout voir d’en haut !', map, view) },
  { name: t('Embrun'), line: t('De ce côté du pont, tout est classé. Une entreprise vous recontacte ? Remettez son dossier en cours, et elle retraverse.') },
  { name: t('Galet'), line: t('Un refus se range ici, et la ville continue. Moi, je guette les voitures. Certains matins, une bleue gronde plus fort que les autres…') },
];

export function dialogueFor(npc: NpcId, context: DialogueContext): Dialogue {
  const { quests, progress, waiting, ready, due, grapes, ducklings, gift, applications, purse, keys } = context;
  switch (npc) {
    case 'home': return { name: '', lines: [], choices: [BYE] };
    case 'center':
      return {
        name: t('Olive, conseillère'),
        lines: [
          applications === 0
            ? t('Bienvenue au Centre d’emploi ! La borne ouvre les sites d’offres, et l’automate cherche pour vous avec une IA et votre profil. Une annonce vous plaît ? Attrapez-la, et l’entreprise ouvrira ses portes en ville.')
            : waiting === 1
              ? t('Une offre vous attend sur le panneau. On y jette un œil ?')
              : waiting > 1
                ? t('{0} vous attendent sur le panneau. On les trie ensemble ?', pluralize(waiting, 'offre'))
                : ready > 0
                  ? t('Tout est trié, bravo. Il reste {0} à envoyer, sur le panneau vert.', pluralize(ready, 'candidature'))
                  : t('Tout est trié, bravo. Envie de chercher de nouvelles offres ?'),
        ],
        choices: [
          { label: t('Chercher à la main'), do: { panel: 'browser' } },
          ...(waiting > 0 ? [{ label: t('Trier les offres'), do: { panel: 'triage' as const } }] : []),
          ...(ready > 0 ? [{ label: t('Envoyer mes candidatures'), do: { panel: 'ready' as const } }] : []),
          { label: t('Faire chercher une IA avec mon profil'), do: { panel: 'assistant' } },
          { label: t('Noter une candidature'), do: { panel: 'new' } },
          ...(applications > 0 ? [{ label: t('Préparer mon relevé France Travail'), do: { panel: 'export' as const } }] : []),
          BYE,
        ],
      };
    case 'hall': {
      const next = quests[0];
      return {
        name: t('Madame Carapace, maire'),
        lines: [
          progress ? t('Citoyen de niveau {0}, avec {1} XP. La ville est fière de vous.', progress.level, progress.xp) : t('Bienvenue à la mairie.'),
          ...(next ? [t('Si j’étais vous, je commencerais par un objectif, « {0} ».', questTitle(next))] : []),
        ],
        choices: [
          ...(next?.target ? [{ label: t('Montrez-moi le chemin'), do: { track: next.id } }] : []),
          { label: t('Voir mes succès'), do: { panel: 'trophies' } },
          { label: t('Voir mes statistiques'), do: { panel: 'stats' } },
          BYE,
        ],
      };
    }
    case 'post':
      return {
        name: t('Plume, facteur'),
        lines: [due > 0 ? t('Rrrou ! J’ai de la place dans ma sacoche. Il vous reste {0} à relancer.', pluralize(due, 'candidature')) : t('Rrrou ! Aucune relance aujourd’hui. Reposez vos pattes.')],
        choices: [{ label: t('Voir les relances'), do: { panel: 'post' } }, BYE],
      };
    case 'cafe':
      return {
        name: t('Mochi le chat barista'),
        lines: [t('Un chocolat chaud, et une question d’entretien ? Je fais le recruteur, vous répondez à voix haute.')],
        choices: [{ label: t('S’entraîner'), do: { panel: 'training' } }, BYE],
      };
    case 'workshop':
      return {
        name: t('Boulon, bricoleur'),
        lines: [t('Rappels, thème, extension, sauvegardes… Ici, on règle tout R-Tracker. Qu’est-ce que je resserre ?')],
        choices: [{ label: t('Ouvrir les paramètres'), do: { panel: 'settings' } }, { label: t('À propos'), do: { panel: 'about' } }, BYE],
      };
    case 'port':
      return {
        name: t('Capitaine Loutre'),
        lines: [t('Ohé ! Un fichier à débarquer ? Ma grue soulève l’Excel, le CSV et le JSON, dans les deux sens. Je peux aussi mettre vos données à l’abri dans la cale.')],
        choices: [{ label: t('Importer un fichier'), do: { panel: 'import' } }, { label: t('Exporter mes candidatures'), do: { panel: 'export' } }, { label: t('Sauvegarder mes données'), do: { panel: 'backup' } }, BYE],
      };
    case 'sage':
      return gift
        ? { name: t('Yuzu, sage de l’étang'), lines: [t('Le renard de la fable disait les raisins trop verts, parce qu’il n’osait plus sauter. Vous, vous sautez.')], choices: [BYE] }
        : {
          name: t('Yuzu, sage de l’étang'),
          lines: [
            t('Un renard dans mon bain ? Vous cherchez, vous flairez, vous recommencez. C’est tout le secret, vous savez.'),
            t('Tenez, prenez une mandarine. Sur la tête, elle aide à garder son calme. Croyez-en un raton laveur.'),
          ],
          choices: [{ label: t('Merci, Yuzu !'), do: { gift: true } }],
        };
    case 'merchant':
      return {
        name: t('Châtaigne, marchande'),
        lines: [
          grapes === 0
            ? t('Ici, tout se paie en raisin ! Quinze grappes mûrissent chaque jour en ville. Votre flair devrait vous aider.')
            : t('Vous avez {0} en poche. Écharpes, pelages, bottes de course, des fusées pour les grands jours, et même une casquette qui vole !', pluralize(purse, 'grappe')),
        ],
        choices: [{ label: t('Voir l’étal'), do: { panel: 'shop' } }, BYE],
      };
    default: {
      const index = Number(npc.slice('villager-'.length));
      const people = villagers(keys);
      const villager = people[index % people.length];
      const lines = [villager.line];
      if (index === 1 && ducklings === DUCKLINGS) lines[0] = t('Toute la famille est réunie ! Regardez comme ils vous suivent.');
      if (index === 5 && grapes > 0) lines.push(t('Vous en avez déjà ramassé {0}. Quel flair !', grapes));
      return { name: villager.name, lines, choices: [BYE] };
    }
  }
}

export function receptionDialogue(company: Company, labelOf: (status: string) => string, titleOf: (id: string) => string): Dialogue {
  const { key, applications, rejected, abandoned } = company;
  const [main] = applications;
  const word: Partial<Record<Company['phase'], string>> = {
    prospect: t('Bienvenue chez {0}. Le poste vous intéresse ? Votre dossier est sur le bureau.', company.name),
    sent: t('Votre candidature est bien arrivée chez {0}. Nous l’étudions.', company.name),
    responded: t('Nous vous avons répondu ! La suite est dans votre dossier.'),
    interview: t('Vous avez un entretien avec nous. Un passage au café pour vous préparer ?'),
    offer: t('Félicitations ! C’est vous que nous avons choisi, et toute l’équipe a hâte de vous accueillir chez {0}. Votre proposition vous attend sur le bureau. Prenez le temps de la lire, et bravo pour le chemin parcouru !', company.name),
    accepted: t('Mais c’est notre nouvelle recrue ! Bienvenue dans l’équipe !'),
    rejected: t('Cette fois, ce n’était pas la bonne. {0} vous souhaite une belle suite.', company.name),
    ghosted: t('Il n’y a personne pour répondre… La poussière s’accumule.'),
    withdrawn: t('Vous aviez retiré votre candidature. J’ai gardé le dossier dans un tiroir, au cas où.'),
  };
  const { silent } = company;
  return {
    name: silent ? t('Ancien accueil, {0}', company.name) : t('Accueil, {0}', company.name),
    lines: [silent ? t('… (Le squelette tient encore son badge de visiteur. Lui aussi attendait une réponse.)') : word[company.phase] ?? '', ...(applications.length > 1 ? [t('Vous avez {0} chez nous.', pluralize(applications.length, 'dossier'))] : [])],
    choices: [
      ...(main ? [{ label: t('Voir le dossier {0} ({1})', titleOf(main.id), labelOf(main.status)), do: { company: key, id: main.id } }] : []),
      ...(rejected.length > 0 ? [{ label: t('Dossiers refusés ({0})', rejected.length), do: { company: key, folder: 'rejected' as const } }] : []),
      ...(abandoned.length > 0 ? [{ label: t('Dossiers abandonnés ({0})', abandoned.length), do: { company: key, folder: 'abandoned' as const } }] : []),
      ...(company.phase === 'interview' ? [{ label: t('Aller au café'), do: { guide: { service: 'cafe' as const } } }] : []),
      BYE,
    ],
  };
}

export const HAT_NAMES: Readonly<Record<HatId, string>> = {
  none: t('Rien du tout'),
  mandarin: t('Mandarine'),
  cap: t('Casquette'),
  flower: t('Couronne de fleurs'),
  beanie: t('Bonnet'),
  helmet: t('Casque de chantier'),
  pirate: t('Tricorne'),
  topHat: t('Haut-de-forme'),
  crown: t('Couronne'),
  propeller: t('Casquette à hélice'),
};

export const COAT_NAMES: Readonly<Record<CoatId, string>> = { fox: t('Renard roux'), silver: t('Renard argenté'), arctic: t('Renard polaire'), sakura: t('Renard cerisier') };
export const SCARF_NAMES: Readonly<Record<ScarfId, string>> = { none: t('Rien au cou'), teal: t('Écharpe verte'), france: t('Écharpe tricolore'), red: t('Écharpe rouge'), blue: t('Écharpe bleue'), violet: t('Écharpe violette'), white: t('Écharpe blanche'), gold: t('Écharpe dorée') };

/** Articles qui servent en jeu, et à quoi. */
const TOOLS: Readonly<Partial<Record<WareId, { name: string; hint: string }>>> = {
  rocket: { name: t('Trois fusées'), hint: t('À tirer dehors, quand vous voulez') },
  nose: { name: t('Nez fin'), hint: t('Grappes et canetons s’affichent sur le petit plan') },
  boots: { name: t('Bottes de course'), hint: t('Vous courez un tiers plus vite') },
  'hat-propeller': { name: t('Casquette à hélice'), hint: t('Pour voler tout autour de l’île') },
};
export function wareText(id: WareId): { name: string; hint: string } {
  const tool = TOOLS[id];
  if (tool) return tool;
  return id.startsWith('coat-')
    ? { name: COAT_NAMES[id.slice('coat-'.length) as CoatId], hint: t('Un nouveau pelage') }
    : { name: SCARF_NAMES[id.slice('scarf-'.length) as ScarfId], hint: t('À nouer autour du cou') };
}

export function hatRule(id: HatId): string {
  const rule = HAT_RULES[id];
  if ('level' in rule) return t('Niveau {0}', rule.level);
  if ('grapes' in rule) return t('{0} grappes ramassées', rule.grapes);
  if ('gift' in rule) return t('Un cadeau, à l’étang');
  if ('ware' in rule) return t('{0} grappes au marché', WARES.find((ware) => ware.id === rule.ware)?.price ?? 0);
  return t('Les {0} canetons retrouvés', rule.ducklings);
}

export const TIME_LABELS: Readonly<Record<TimeMode, string>> = {
  cycle: t('Le temps passe'),
  real: t('Comme dehors'),
  day: t('Plein jour'),
  sunset: t('Coucher de soleil'),
  night: t('Nuit'),
};

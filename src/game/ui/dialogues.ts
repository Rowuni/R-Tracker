import type { Progress } from '@shared/progress';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Company } from '../companies';
import { DUCKLINGS, type Quest, type QuestId, type Target } from '../quests';
import type { NpcId, PanelId } from '../world/zone';
import { questTitle } from './texts';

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

/** Où en est le joueur : les habitants en parlent. */
interface DialogueContext {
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

type Talk = (context: DialogueContext) => Dialogue;

function counselWords({ applications, waiting, ready }: DialogueContext): string {
  if (applications === 0) return t('Bienvenue au Centre d’emploi ! La borne ouvre les sites d’offres, et l’automate cherche pour vous avec une IA et votre profil. Une annonce vous plaît ? Attrapez-la, et l’entreprise ouvrira ses portes en ville.');
  if (waiting === 1) return t('Une offre vous attend sur le panneau. On y jette un œil ?');
  if (waiting > 1) return t('{0} vous attendent sur le panneau. On les trie ensemble ?', pluralize(waiting, 'offre'));
  if (ready > 0) return t('Tout est trié, bravo. Il reste {0} à envoyer, sur le panneau vert.', pluralize(ready, 'candidature'));
  return t('Tout est trié, bravo. Envie de chercher de nouvelles offres ?');
}

const counselor: Talk = (context) => {
  const { applications, waiting, ready } = context;
  return {
    name: t('Olive, conseillère'),
    lines: [counselWords(context), ...(waiting > 1 ? [t('Un coup de vent en a dispersé quelques-unes en ville. Regardez les panneaux, les jardins, le sable… et le ciel, la nuit.')] : [])],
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
};

const mayor: Talk = ({ quests: [next], progress }) => ({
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
});

const sage: Talk = ({ gift }) => ({
  name: t('Yuzu, sage de l’étang'),
  ...(gift
    ? { lines: [t('Le renard de la fable disait les raisins trop verts, parce qu’il n’osait plus sauter. Vous, vous sautez.')], choices: [BYE] }
    : {
      lines: [
        t('Un renard dans mon bain ? Vous cherchez, vous flairez, vous recommencez. C’est tout le secret, vous savez.'),
        t('Tenez, prenez une mandarine. Sur la tête, elle aide à garder son calme. Croyez-en un raton laveur.'),
      ],
      choices: [{ label: t('Merci, Yuzu !'), do: { gift: true } }],
    }),
});

const villager = (index: number, { ducklings, grapes, keys }: DialogueContext): Dialogue => {
  const people = villagers(keys);
  const { name, line } = people[index % people.length];
  const lines = [line];
  if (index === 1 && ducklings === DUCKLINGS) lines[0] = t('Toute la famille est réunie ! Regardez comme ils vous suivent.');
  if (index === 5 && grapes > 0) lines.push(t('Vous en avez déjà ramassé {0}. Quel flair !', grapes));
  return { name, lines, choices: [BYE] };
};

/** Ceux qui tiennent un lieu ; tous les autres sont des passants. */
const TALKS: Readonly<Partial<Record<NpcId, Talk>>> = {
  home: () => ({ name: '', lines: [], choices: [BYE] }),
  center: counselor,
  hall: mayor,
  post: ({ due }) => ({
    name: t('Plume, facteur'),
    lines: [due > 0 ? t('Rrrou ! J’ai de la place dans ma sacoche. Il vous reste {0} à relancer.', pluralize(due, 'candidature')) : t('Rrrou ! Aucune relance aujourd’hui. Reposez vos pattes.')],
    choices: [{ label: t('Voir les relances'), do: { panel: 'post' } }, BYE],
  }),
  cafe: () => ({
    name: t('Mochi le chat barista'),
    lines: [t('Un chocolat chaud, et une question d’entretien ? Je fais le recruteur, vous répondez à voix haute.')],
    choices: [{ label: t('S’entraîner'), do: { panel: 'training' } }, BYE],
  }),
  workshop: () => ({
    name: t('Boulon, bricoleur'),
    lines: [t('Rappels, thème, extension, sauvegardes… Ici, on règle tout R-Tracker. Qu’est-ce que je resserre ?')],
    choices: [{ label: t('Ouvrir les paramètres'), do: { panel: 'settings' } }, { label: t('À propos'), do: { panel: 'about' } }, BYE],
  }),
  port: () => ({
    name: t('Capitaine Loutre'),
    lines: [t('Ohé ! Un fichier à débarquer ? Ma grue soulève l’Excel, le CSV et le JSON, dans les deux sens. Je peux aussi mettre vos données à l’abri dans la cale.')],
    choices: [{ label: t('Importer un fichier'), do: { panel: 'import' } }, { label: t('Exporter mes candidatures'), do: { panel: 'export' } }, { label: t('Sauvegarder mes données'), do: { panel: 'backup' } }, BYE],
  }),
  sage,
  merchant: ({ grapes, purse }) => ({
    name: t('Châtaigne, marchande'),
    lines: [
      grapes === 0
        ? t('Ici, tout se paie en raisin ! Quinze grappes mûrissent chaque jour en ville. Votre flair devrait vous aider.')
        : t('Vous avez {0} en poche. Écharpes, pelages, bottes de course, des fusées pour les grands jours, et même une casquette qui vole !', pluralize(purse, 'grappe')),
    ],
    choices: [{ label: t('Voir l’étal'), do: { panel: 'shop' } }, BYE],
  }),
};

export const dialogueFor = (npc: NpcId, context: DialogueContext): Dialogue => TALKS[npc]?.(context) ?? villager(Number(npc.slice('villager-'.length)), context);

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

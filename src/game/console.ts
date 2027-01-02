import { normalizeText } from '@shared/text';
import { TRIAL_KINDS, type TrialKind } from '@shared/trials';
import { pluralize } from '@/lib/format';
import { LANG, t } from '@/lib/i18n';
import { CITY_SONGS, PERIODS, type Period } from './core/hours';
import { ROOM_SONGS } from './core/rooms';
import type { Song } from './core/song';
import type { ServiceId } from './models/services';
import { SEASONS, type Season } from './season';

export const COMMANDS = ['help', 'fps', 'stats', 'noclip', 'speed', 'time', 'season', 'tp', 'where', 'boxes', 'grapes', 'unlock', 'party', 'star', 'car', 'song', 'tour', 'restart', 'bases', 'base', 'home', 'clear', 'close'] as const;
export type CommandId = (typeof COMMANDS)[number];

interface CommandInfo {
  /** Tous les noms acceptés, sans accent ; les deux premiers s'affichent, en français puis en anglais. */
  names: readonly [string, string, ...string[]];
  argument?: string;
  hint: string;
}

export const COMMAND_INFO: Readonly<Record<CommandId, CommandInfo>> = {
  help: { names: ['aide', 'help', '?'], hint: t('Liste des commandes') },
  fps: { names: ['fps', 'fps'], hint: t('Affiche ou masque les images par seconde') },
  stats: { names: ['stats', 'stats', 'perf'], hint: t('Affiche ou masque le détail des performances') },
  noclip: { names: ['noclip', 'noclip', 'vol', 'fly'], hint: t('Traverse tout ; sauter monte, flairer descend') },
  speed: { names: ['vitesse', 'speed'], argument: '1-10', hint: t('Multiplie la vitesse du renard') },
  time: { names: ['heure', 'time'], argument: '0-24', hint: t('Règle l’heure de la ville') },
  season: { names: ['saison', 'season'], argument: t('hiver, printemps, été, automne, ou rien'), hint: t('Change la saison de la ville ; sans rien, celle du calendrier') },
  tp: { names: ['tp', 'tp', 'aller', 'go'], argument: t('lieu, entreprise ou x z'), hint: t('Téléporte le renard') },
  where: { names: ['ou', 'where', 'position', 'pos'], hint: t('Donne la position du renard') },
  boxes: { names: ['collisions', 'collisions', 'boxes'], hint: t('Dessine les obstacles') },
  grapes: { names: ['raisins', 'grapes'], argument: '50', hint: t('Ajoute des grappes à votre poche') },
  unlock: { names: ['debloquer', 'unlock'], hint: t('Ouvre toute la garde-robe et le marché') },
  party: { names: ['fete', 'party'], hint: t('Tire un feu d’artifice') },
  star: { names: ['etoile', 'star'], hint: t('Fait tomber une étoile filante, avec une offre à trier') },
  car: { names: ['voiture', 'car', 'auto'], argument: t('camaro, rare, vélo, ou rien'), hint: t('Gare une voiture devant le renard') },
  song: { names: ['musique', 'music', 'song'], argument: t('soirée, mairie, ville, ou rien'), hint: t('Joue la musique d’un moment de la journée ou d’un lieu, ou un morceau du compositeur ; « ville » suit l’heure') },
  tour: { names: ['tuto', 'tutorial', 'visite', 'tour'], hint: t('Relance la visite de la ville, sans rien effacer') },
  restart: { names: ['recommencer', 'restart', 'reset'], argument: t('oui'), hint: t('Efface la partie (raisins, tenues, canetons), pas vos candidatures, puis lance la visite') },
  bases: { names: ['bases', 'bases', 'db', 'dbs'], hint: t('Liste des bases d’essai') },
  base: { names: ['base', 'load', 'charger'], argument: t('nom'), hint: t('Charge une base d’essai ; la vôtre n’est pas touchée') },
  home: { names: ['retour', 'back', 'mesdonnees', 'real'], hint: t('Revient à vos données') },
  clear: { names: ['effacer', 'clear', 'cls'], hint: t('Vide la console') },
  close: { names: ['fermer', 'close', 'exit'], hint: t('Ferme la console') },
};

export const nameOf = (id: CommandId): string => COMMAND_INFO[id].names[LANG === 'fr' ? 0 : 1];

const SEASON_NAMES: Readonly<Record<Season, readonly string[]>> = {
  winter: ['hiver', 'winter'], spring: ['printemps', 'spring'], summer: ['ete', 'summer'], autumn: ['automne', 'autumn', 'fall'],
};
export const findSeason = (name: string): Season | null => SEASONS.find((season) => SEASON_NAMES[season].includes(normalizeText(name).trim())) ?? null;

interface TrialInfo {
  names: readonly [string, string, ...string[]];
  hint: string;
}

const count = (n: number): string => pluralize(n, 'candidature');
export const TRIAL_INFO: Readonly<Record<TrialKind, TrialInfo>> = {
  empty: { names: ['vierge', 'empty', 'vide', '0'], hint: t('Aucune candidature, comme au tout premier jour') },
  demo: { names: ['demo', 'demo'], hint: t('Les données de la démonstration') },
  medium: { names: ['500', '500'], hint: count(500) },
  large: { names: ['2500', '2500'], hint: count(2500) },
  huge: { names: ['5000', '5000'], hint: count(5000) },
  giant: { names: ['25000', '25000'], hint: count(25_000) },
  colossal: { names: ['50000', '50000', 'max'], hint: t('{0}, la limite, rien que pour voir', count(50_000)) },
  closed: { names: ['refus', 'rejected'], hint: t('Que des refus et des abandons, tout est sur l’autre île') },
  silent: { names: ['silence', 'silent'], hint: t('Des entreprises qui n’ont jamais répondu') },
  columns: { names: ['colonnes', 'columns'], hint: t('Un pipeline très personnalisé, avec 18 colonnes et plusieurs par étape') },
  interviews: { names: ['entretiens', 'interviews'], hint: t('Entretiens, propositions et offres acceptées') },
  late: { names: ['retards', 'late'], hint: t('Soixante relances en retard') },
  triage: { names: ['tri', 'triage'], hint: t('Cent cinquante offres à trier') },
  crowded: { names: ['foule', 'crowded'], hint: t('Quatre-vingt-dix candidatures chez deux entreprises') },
  names: { names: ['noms', 'names'], hint: t('Noms d’entreprises très longs, très courts ou étrangers') },
  sectors: { names: ['secteurs', 'sectors', 'batiments', 'buildings'], hint: t('Tous les bâtiments d’entreprise, une rue par secteur') },
  brands: { names: ['marques', 'brands', 'entreprises', 'connues'], hint: t('Des entreprises connues, chacune avec son bâtiment') },
  island: { names: ['ile', 'island', 'test', 'labo'], hint: t('L’île d’essai, avec tous les bâtiments, personnages, véhicules et décors à la suite') },
  complete: { names: ['succes', 'complete', 'complet'], hint: t('Tous les succès, ou presque') },
};
export const trialName = (kind: TrialKind): string => TRIAL_INFO[kind].names[LANG === 'fr' ? 0 : 1];

const plain = (text: string): string => normalizeText(text).replace(/\s+/g, '');

export function findTrial(name: string): TrialKind | null {
  const wanted = plain(name);
  return TRIAL_KINDS.find((kind) => kind === wanted || TRIAL_INFO[kind].names.includes(wanted)) ?? null;
}

export interface Typed {
  id: CommandId;
  /** Ce qui suit le nom de la commande. */
  argument: string;
  /** Le même texte, en nombres : « 12 -4,5 ». */
  numbers: readonly number[];
}

export function parseCommand(line: string): Typed | null {
  const [, word = '', argument = ''] = /^\s*\/?(\S+)\s*(.*?)\s*$/.exec(line) ?? [];
  // « ? » n'a ni lettre ni chiffre : le nom simplifié serait vide.
  const wanted = plain(word) || word;
  const id = COMMANDS.find((command) => command === wanted || COMMAND_INFO[command].names.includes(wanted));
  if (!id) return null;
  const parts = argument.split(/[\s;]+/).filter(Boolean).map((part) => Number(part.replace(',', '.')));
  return { id, argument, numbers: parts.every(Number.isFinite) ? parts : [] };
}

const PERIOD_NAMES: Readonly<Record<Period, readonly string[]>> = {
  morning: ['matin', 'morning'], afternoon: ['apresmidi', 'aprem', 'afternoon'], evening: ['soiree', 'soir', 'evening'], night: ['nuit', 'night'],
};
const ROOM_NAMES: Readonly<Record<ServiceId, readonly string[]>> = {
  home: ['maison', 'home'], center: ['emploi', 'centre', 'job'], hall: ['mairie', 'hall'], post: ['poste', 'post'], cafe: ['cafe'], workshop: ['atelier', 'workshop'],
};
/** « soirée », « mairie » : la musique de ce moment ou de ce lieu ; null s'il n'en a pas. */
export function findSong(name: string): Song | null {
  const period = PERIODS.find((p) => PERIOD_NAMES[p].includes(plain(name)));
  const room = (Object.keys(ROOM_NAMES) as ServiceId[]).find((r) => ROOM_NAMES[r].includes(plain(name)));
  return period ? CITY_SONGS[period] : (room && ROOM_SONGS[room]) ?? null;
}

/** Complète la commande, ou le nom d'une base ; null s'il n'y a rien à ajouter. */
export function complete(line: string): string | null {
  const [, start, base] = /^\s*(\S+)\s+(\S+)$/.exec(line) ?? [];
  if (base !== undefined) {
    if (parseCommand(start)?.id !== 'base') return null;
    const kind = TRIAL_KINDS.find((k) => trialName(k).startsWith(plain(base)));
    return kind ? `${start} ${trialName(kind)}` : null;
  }
  const typed = plain(line);
  if (typed === '' || /\s/.test(line.trimStart())) return null;
  const id = COMMANDS.find((command) => nameOf(command).startsWith(typed));
  return id ? nameOf(id) + (COMMAND_INFO[id].argument ? ' ' : '') : null;
}

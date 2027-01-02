import type { ReactNode } from 'react';
import { normalizeText } from '@shared/text';
import { TRIAL_KINDS, type Trial, type TrialKind } from '@shared/trials';
import { formatNumber, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Company } from '../../companies';
import { COMMANDS, COMMAND_INFO, TRIAL_INFO, findSeason, findSong, findTrial, nameOf, parseCommand, trialName, type CommandId, type Typed } from '../../console';
import { parseSong } from '../../core/song';
import type { Engine } from '../../engine';
import type { Summoned } from '../../play/driving';
import type { Target } from '../../quests';
import { ALL_HATS, WARES, restartSave } from '../../save';
import { SERVICE_SITES } from '../../world/layout';
import { pickText } from '../pick-file';
import { FAR_NAME, targetName } from '../texts';
import type { ChangeSave } from './use-save';

export type MeterKind = 'fps' | 'stats';

/** Ce que les commandes de la console peuvent toucher. */
export interface Tools {
  engine: Engine;
  companies: readonly Company[];
  trial: Trial | null;
  change: ChangeSave;
  /** Affiche ou masque les mesures ; rend ce qu'il en est ensuite. */
  toggleMeter: (kind: MeterKind) => boolean;
  startTour: () => void;
  onBase: (kind: TrialKind | null) => void;
  onRestart: () => void;
  clear: () => void;
  close: () => void;
}

interface Call extends Tools, Pick<Typed, 'argument'> {
  numbers: readonly (number | undefined)[];
  say: (...answers: ReactNode[]) => void;
  /** Rappelle comment s'écrit la commande. */
  usage: () => void;
}

const YES = /^(?:oui|yes|o|y)$/i;
const TOWN_WORDS = /^(?:ville|city)$/i;
const VEHICLES: readonly (readonly [RegExp, Summoned])[] = [[/^(?:camaro|zl1|bleue?|blue)$/i, 'camaro'], [/^rare$/i, 'rare'], [/^(?:v[ée]lo|bike)$/i, 'bike']];

const onOff = (on: boolean): string => (on ? t('Activé.') : t('Désactivé.'));
/** Vrai si ce nombre est écrit, et dans ces limites. */
const within = (value: number | undefined, min: number, max: number): value is number => value !== undefined && value >= min && value <= max;

function playSong({ engine: { audio }, argument, say, usage }: Call): void {
  const named = findSong(argument);
  if (TOWN_WORDS.test(argument)) {
    audio.setSong(null);
    say(t('La musique suit de nouveau l’heure.'));
  } else if (named) {
    audio.setSong(named);
    say(t('Vous écoutez {0}.', named.name));
  } else if (argument !== '') usage();
  else pickText('.json,application/json', (text) => {
    const song = parseSong(text);
    if (song) audio.setSong(song);
    say(song ? t('Vous écoutez {0}.', song.name) : t('Ce fichier n’est pas un morceau du compositeur.'));
  });
}

function goTo({ engine, companies, argument, numbers: [x, z], say, usage }: Call): void {
  const target = x !== undefined && z !== undefined ? { x, z } : findPlace(argument, companies, engine);
  if (target) {
    engine.travel(target);
    say(t('En route.'));
  } else if (argument === '') usage();
  else say(t('Aucun lieu ne correspond.'));
}

/** Une ligne d'aide : le nom, puis ce que ça fait. */
const Help = ({ name, wide = false, children }: { name: ReactNode; wide?: boolean; children: ReactNode }) => (
  <span className={wide ? 'grid grid-cols-[16rem_1fr] gap-x-3 max-sm:grid-cols-1' : 'grid grid-cols-[10rem_1fr] gap-x-3'}><b className="text-white">{name}</b><span>{children}</span></span>
);

const RUN: Readonly<Record<CommandId, (call: Call) => void>> = {
  help: ({ say }) => say(...COMMANDS.map((id) => <Help key={id} wide name={<>{nameOf(id)}{COMMAND_INFO[id].argument && ` <${COMMAND_INFO[id].argument}>`}</>}>{COMMAND_INFO[id].hint}</Help>)),
  fps: ({ toggleMeter, say }) => say(onOff(toggleMeter('fps'))),
  stats: ({ toggleMeter, say }) => say(onOff(toggleMeter('stats'))),
  noclip: ({ engine, say }) => {
    engine.cheat({ noclip: !engine.noclip });
    say(onOff(engine.noclip));
  },
  boxes: ({ engine, say }) => {
    engine.showColliders(!engine.collidersShown);
    say(onOff(engine.collidersShown));
  },
  speed: ({ engine, numbers: [haste], say, usage }) => {
    if (!within(haste, 0.1, 10)) return usage();
    engine.cheat({ haste });
    say(t('Vitesse multipliée par {0}', formatNumber(haste)));
  },
  time: ({ engine, change, numbers: [hour], say, usage }) => {
    if (!within(hour, 0, 24)) return usage();
    // Une heure choisie n'a de sens que si le temps n'est pas fixé par les réglages.
    change({ time: 'cycle' });
    engine.setHour(hour);
    say(t('Il est {0} h en ville.', formatNumber(hour)));
  },
  season: ({ argument, change, say, usage }) => {
    const season = argument === '' ? 'date' : findSeason(argument);
    if (!season) return usage();
    change({ season });
    say(t('La ville change de saison.'));
  },
  where: ({ engine: { player: { x, y, z } }, say }) => say(`${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`),
  tp: goTo,
  grapes: ({ change, numbers: [count], say, usage }) => {
    if (!within(count, 1, 10_000)) return usage();
    const more = Math.round(count);
    change(({ grapes }) => ({ grapes: { ...grapes, total: grapes.total + more } }));
    say(t('Et {0} de plus.', pluralize(more, 'grappe')));
  },
  unlock: ({ change, say }) => {
    change({ rockets: 50, owned: [ALL_HATS, ...WARES.map((w) => w.id).filter((ware) => ware !== 'rocket')], gift: true });
    say(t('Toute la garde-robe est ouverte.'));
  },
  party: ({ engine, say }) => say(engine.fireworks(14) ? t('Pan !') : t('Il faut être dehors.')),
  star: ({ engine, say }) => say(engine.wish() ? t('Levez le museau !') : t('Il faut être dehors, avec au moins deux offres à trier.')),
  car: ({ engine, argument, say }) => say(engine.summon(VEHICLES.find(([name]) => name.test(argument))?.[1] ?? 'car') ? t('Elle est garée devant vous.') : t('Il faut être dehors, et à pied.')),
  song: playSong,
  tour: ({ startTour }) => startTour(),
  restart: ({ engine, argument, onRestart, say }) => {
    if (!YES.test(argument)) {
      say(t('Raisins, tenues, canetons, niveau du café et statistiques du jeu seront effacés, pas vos candidatures. Pour confirmer, écrivez {0} {1}', nameOf('restart'), COMMAND_INFO.restart.argument ?? ''));
      return;
    }
    engine.goHome();
    engine.takeTally();
    restartSave();
    onRestart();
  },
  bases: ({ say }) => say(...TRIAL_KINDS.map((kind) => <Help key={kind} name={trialName(kind)}>{TRIAL_INFO[kind].hint}</Help>), t('Vos vraies données ne changent pas, et « {0} » y ramène.', nameOf('home'))),
  base: ({ argument, onBase, say }) => {
    const kind = findTrial(argument);
    if (kind) onBase(kind);
    else say(t('Base inconnue. Tapez « {0} » pour la liste.', nameOf('bases')));
  },
  home: ({ trial, onBase, say }) => {
    if (trial) onBase(null);
    else say(t('Vous êtes déjà sur vos données.'));
  },
  clear: ({ clear }) => clear(),
  close: ({ close }) => close(),
};

/** Exécute une ligne de la console. */
export function runLine(line: string, tools: Tools, say: Call['say']): void {
  const command = parseCommand(line);
  if (!command) {
    say(t('Commande inconnue. Tapez « {0} » pour la liste.', nameOf('help')));
    return;
  }
  const { id, argument, numbers } = command;
  RUN[id]({ ...tools, argument, numbers, say, usage: () => say(t('Écrivez {0} {1}', nameOf(id), COMMAND_INFO[id].argument ?? '')) });
}

/** Lieu ou entreprise dont le nom commence par ce texte, ou le contient. */
function findPlace(text: string, companies: readonly Company[], engine: Engine): { x: number; z: number; yaw?: number } | null {
  const wanted = normalizeText(text);
  if (wanted === '') return null;
  const places: [string, Target][] = [
    ...SERVICE_SITES.map(({ id }): Target => ({ service: id })), { spot: 'port' } as const, { spot: 'market' } as const,
  ].map((target) => [targetName(target, []), target]);
  if (engine.open) places.push([FAR_NAME, { spot: 'far' }]);
  places.push(...companies.map((c): [string, Target] => [c.name, { company: c.key }]));
  const named = places.map(([name, target]) => [normalizeText(name), target] as const);
  const found = named.find(([name]) => name.startsWith(wanted)) ?? named.find(([name]) => name.includes(wanted));
  return found ? engine.locate(found[1]) : null;
}

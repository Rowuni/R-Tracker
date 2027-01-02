import { z } from 'zod';
import { DEFAULT_KEYS, validKeys } from './core/keys';
import { QUALITIES } from './core/pace';
import { CARS } from './models/cars';
import { COATS, HATS, SCARVES, type CoatId, type HatId, type ScarfId } from './models/characters';
import { QUEST_IDS } from './quests';
import { SEASON_MODES } from './season';
import { sumTally, type Tally } from './tally';
import type { Find } from './world/town/finds';

const KEY = 'r-tracker:game';

export const TIME_MODES = ['cycle', 'real', 'day', 'sunset', 'night'] as const;
export type TimeMode = (typeof TIME_MODES)[number];

/** follow : la caméra suit le renard de dos. iso : vue isométrique, de haut. */
const VIEW_MODES = ['follow', 'iso'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

/** Ce que le flair cherche : tout, ou une seule sorte de trouvaille. */
export const SCENTS = ['all', 'triage', 'grapes', 'duckling'] as const satisfies readonly ('all' | Find['icon'])[];
export type Scent = (typeof SCENTS)[number];

export const MAP_SIZES = ['small', 'medium', 'large'] as const;
export type MapSize = (typeof MAP_SIZES)[number];

const HAT_IDS = Object.keys(HATS) as [HatId, ...HatId[]];
const COAT_IDS = Object.keys(COATS) as [CoatId, ...CoatId[]];
const SCARF_IDS = Object.keys(SCARVES) as [ScarfId, ...ScarfId[]];

/** Une partie abîmée ou d'une ancienne version repart des valeurs par défaut, champ par champ. */
const saveSchema = z.object({
  view: z.enum(VIEW_MODES).catch('follow'),
  lots: z.record(z.string(), z.record(z.string(), z.number().int().min(0))).catch({}),
  /** Une ville ne rétrécit pas : des carrefours disparaîtraient. */
  sizes: z.record(z.string(), z.tuple([z.number().int().min(1).max(5000), z.number().int().min(1).max(5000)])).catch({}),
  position: z.object({ x: z.number(), z: z.number(), yaw: z.number() }).nullable().catch(null),
  hat: z.enum(HAT_IDS).catch('none'),
  /** Grappes ramassées : celles du jour, et le total. */
  grapes: z.object({ day: z.string(), found: z.array(z.number().int()), total: z.number().int().min(0) }).catch({ day: '', found: [], total: 0 }),
  ducklings: z.array(z.number().int()).catch([]),
  time: z.enum(TIME_MODES).catch('cycle'),
  sound: z.boolean().catch(true),
  music: z.boolean().catch(true),
  shadows: z.boolean().catch(true),
  quality: z.enum(QUALITIES).catch('auto'),
  /** Vitesse de la caméra : 1, celle d'origine. */
  turning: z.number().min(0.4).max(1.6).catch(1),
  season: z.enum(SEASON_MODES).catch('date'),
  /** Flocons, pétales, feuilles et lucioles. */
  falling: z.boolean().catch(true),
  met: z.boolean().catch(false),
  /** Le sage de l'étang a offert sa mandarine. */
  gift: z.boolean().catch(false),
  /** Objectif suivi : une traînée jaune y mène. */
  tracked: z.enum(QUEST_IDS).nullable().catch(null),
  minimap: z.enum(MAP_SIZES).catch('small'),
  scent: z.enum(SCENTS).catch('all'),
  keys: z.record(z.string(), z.string()).transform((keys) => validKeys(keys)).catch(DEFAULT_KEYS),
  coat: z.enum(COAT_IDS).catch('fox'),
  scarf: z.enum(SCARF_IDS).catch('none'),
  /** Plan de la ville : la quatrième version trace des avenues, et des rues qui serpentent entre elles. */
  plan: z.literal(4).catch(4),
  rockets: z.number().int().min(0).catch(0),
  /** Séries d'entraînement terminées au café. */
  trained: z.number().int().min(0).catch(0),
  /** Grappes dépensées au marché, et ce qu'elles ont payé. */
  spent: z.number().int().min(0).catch(0),
  owned: z.array(z.string()).catch([]),
  garage: z.number().int().min(0).max(CARS.length - 1).nullable().catch(null),
  /** Recherches dont le pont vers l'autre île s'est ouvert : il ne se referme plus. */
  opened: z.array(z.string()).catch([]),
  tally: z.record(z.string(), z.number().min(0)).catch({}).transform((known) => sumTally(known)),
  /** Entreprises où le renard est déjà entré, par recherche. */
  visited: z.record(z.string(), z.array(z.string())).catch({}),
});
export type Save = z.infer<typeof saveSchema>;

/** Partie d'avant : nouvelles adresses, et départ de la place. Avant la troisième version, la tenue retourne dans la garde-robe. */
function upgrade(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || ('plan' in value && value.plan === 4)) return value;
  const moved = { ...value, plan: 4, lots: {}, sizes: {}, position: null };
  return 'plan' in value && value.plan === 3 ? moved : { ...moved, scarf: 'none', coat: 'fox', hat: 'none' };
}

export function parseSave(raw: string | null): Save {
  let value: unknown = {};
  try {
    value = JSON.parse(raw ?? '{}');
  } catch {
    // partie illisible : on recommence
  }
  // Les raisins ont remplacé les mandarines : une partie commencée avant garde son compte.
  if (typeof value === 'object' && value !== null && 'mandarins' in value && !('grapes' in value)) value = { ...value, grapes: value.mandarins };
  value = upgrade(value);
  const parsed = saveSchema.safeParse(value);
  const save = parsed.success ? parsed.data : saveSchema.parse({});
  return hatUnlocked(save.hat, { level: Infinity, grapes: Infinity, ducklings: Infinity, gift: save.gift, owned: save.owned }) ? save : { ...save, hat: 'none' };
}

/** Pendant l'essai d'une base de la console, la vraie partie est mise de côté : celle-ci ne s'enregistre pas. */
let trial: Save | null = null;
export function startTrial(): void {
  const { keys, quality, turning, season, falling } = loadSave();
  trial = { ...parseSave(null), met: true, keys, quality, turning, season, falling };
}
export function endTrial(): void {
  trial = null;
}

/** Dernière partie lue : une grande ville a des milliers d'adresses, inutile de tout relire à chaque pas. */
let known: { raw: string | null; save: Save } | null = null;

export function loadSave(): Save {
  if (trial) return trial;
  try {
    const raw = localStorage.getItem(KEY);
    if (known?.raw !== raw) known = { raw, save: parseSave(raw) };
    return known!.save;
  } catch {
    return parseSave(null);
  }
}

function storeSave(save: Save): void {
  if (trial) {
    trial = save;
    return;
  }
  try {
    const raw = JSON.stringify(save);
    localStorage.setItem(KEY, raw);
    known = { raw, save };
  } catch {
    // stockage indisponible : la partie n'est pas gardée
  }
}

/** Recommence la partie : tenues, raisins et canetons. Les réglages et les adresses des entreprises restent. */
export function restartSave(): Save {
  const { lots, sizes, keys, sound, music, shadows, quality, turning, season, falling, minimap, scent, view } = loadSave();
  const save = { ...parseSave(null), lots, sizes, keys, sound, music, shadows, quality, turning, season, falling, minimap, scent, view };
  storeSave(save);
  return save;
}

/** Modifie quelques champs de la partie enregistrée, sans toucher aux autres. */
export function updateSave(patch: Partial<Save>): void {
  storeSave({ ...loadSave(), ...patch });
}

/** Enregistre où est le renard, et ce qu'il a fait depuis la dernière fois. */
export function keepWhereabouts(engine: { outside: NonNullable<Save['position']>; takeTally: () => Tally }): void {
  updateSave({ position: engine.outside, tally: sumTally(loadSave().tally, engine.takeTally()) });
}

type HatRule = { level: number } | { grapes: number } | { ducklings: number } | { gift: true } | { ware: WareId };
/** Ce qu'il faut pour porter chaque couvre-chef. */
export const HAT_RULES: Readonly<Record<HatId, HatRule>> = {
  none: { level: 1 },
  mandarin: { gift: true },
  cap: { level: 2 },
  flower: { grapes: 10 },
  beanie: { level: 4 },
  helmet: { grapes: 30 },
  pirate: { ducklings: 5 },
  topHat: { level: 7 },
  crown: { level: 10 },
  propeller: { ware: 'hat-propeller' },
};

interface HatState {
  level: number;
  grapes: number;
  ducklings: number;
  gift: boolean;
  owned: readonly string[];
}

/** Marque de la console : tous les couvre-chefs sont ouverts. */
export const ALL_HATS = 'hats';

export function hatUnlocked(id: HatId, state: HatState): boolean {
  const rule = HAT_RULES[id];
  if ('level' in rule) return state.level >= rule.level;
  if ('grapes' in rule) return state.grapes >= rule.grapes;
  if ('gift' in rule) return state.gift;
  if ('ware' in rule) return state.owned.includes(rule.ware);
  return state.ducklings >= rule.ducklings;
}

export type WareId = `scarf-${ScarfId}` | `coat-${CoatId}` | 'nose' | 'boots' | 'rocket' | 'hat-propeller';
export interface Ware {
  id: WareId;
  price: number;
}
export const ROCKETS = 3;
/** L'étal du marché. Les fusées se rachètent ; le reste est à vous pour de bon. */
export const WARES: readonly Ware[] = [
  { id: 'rocket', price: 1 },
  { id: 'scarf-red', price: 5 }, { id: 'scarf-blue', price: 5 }, { id: 'scarf-violet', price: 5 }, { id: 'scarf-white', price: 5 },
  { id: 'nose', price: 12 },
  { id: 'boots', price: 20 },
  { id: 'scarf-gold', price: 20 },
  { id: 'hat-propeller', price: 30 },
  { id: 'coat-silver', price: 25 }, { id: 'coat-arctic', price: 35 }, { id: 'coat-sakura', price: 45 },
];

/** Grappes encore en poche. Le total ramassé, lui, ne baisse jamais : les couvre-chefs restent acquis. */
export const purse = ({ grapes, spent }: Pick<Save, 'grapes' | 'spent'>): number => Math.max(0, grapes.total - spent);

/** Achète, ou null si c'est trop cher ou déjà pris. */
export function buy(save: Save, { id, price }: Ware): Partial<Save> | null {
  if (purse(save) < price || save.owned.includes(id)) return null;
  const paid = { spent: save.spent + price };
  return id === 'rocket' ? { ...paid, rockets: save.rockets + ROCKETS } : { ...paid, owned: [...save.owned, id], ...wearing(id) };
}

function wearing(id: WareId): Partial<Save> {
  if (id === 'hat-propeller') return { hat: 'propeller' };
  if (id.startsWith('scarf-')) return { scarf: id.slice('scarf-'.length) as ScarfId };
  if (id.startsWith('coat-')) return { coat: id.slice('coat-'.length) as CoatId };
  return {};
}

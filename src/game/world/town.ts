import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, PointLight, Vector3, type BufferGeometry, type Camera, type MeshLambertMaterial as Lambert, type Object3D,
} from 'three';
import { t } from '@/lib/i18n';
import { type Company } from '../companies';
import { Actor } from '../core/actor';
import { Colliders, type Box } from '../core/colliders';
import type { Effects } from '../core/effects';
import { at, toGeometry, type Kit, type KitOptions } from '../core/kit';
import { iconModel, iconOffset, iconOn, iconSize, type IconId } from '../core/bitmap';
import { advance, type Job } from '../core/job';
import { Scout, type Point } from '../core/nav';
import { buildPlain } from '../core/plain';
import type { Copy } from '../core/pool';
import { SeeThrough, type Screen } from '../core/see-through';
import { ball, box, cyl, hash, mix, pair, random, seedOf, type Model } from '../core/model';
import { ROOF_GARDEN, companyBuilding, serviceBuilding, type Building } from '../models/buildings';
import { INDUSTRIES } from '../industries';
import { BIKES, CAMARO, CARS, RARES } from '../models/cars';
import { DUCKLING, GRAPES, HATS, SPECIES as EVERYONE, critter, type Species } from '../models/characters';
import { PAD, frame } from '../models/furniture';
import {
  BARREL, BENCH, BOLLARD, BRIDGE_NOTICE, BRIDGE_RAIL, BRIDGE_SPAN, BUOY, CAMPFIRE, CARGO, CRANE, CRATE, FENCE, GAPS, KIOSK, LIGHTHOUSE, LILY, LOG, MAILBOX, PALM, REEDS,
  RACK, STALL, STALL_STEP, TENT, TREES, WAREHOUSE, WHEEL, WHEEL_RIM, WHEEL_STAND, YARDS, beachParasol, bridgeBarrier, bridgeCables, bridgeGate, cabin, containers, flowerbed, gondola, sailboat, towel,
} from '../models/nature';
import {
  BOULEVARD, DECKS, DECK_TOP, ESPLANADE, FAR_LOTS, KERB, LIGHTHOUSE_AT, MARINA, PARK, PIER_HEAD, PLAZA, POND, QUAYS, RING, ROAD, SERVICE_SITES, SHORE_LINE, SLOT, WATER_LEVEL, doorstep, within,
  type Layout, type Lot, type Plan, type Rect, type ServiceSite, type Street,
} from './layout';
import { exhibitItems, labelOf } from './exhibits';
import { greenery } from './greens';
import { beachItems } from './beach';
import { headingAt, stopsOf, waitingAt, type BusStop } from './buses';
import { GARAGE_BAY, GARAGE_STOP, HOME_GROUNDS, homeItems, mosaicGeometry, onRack, plazaItems, type Ready, MARKET } from './hub';
import { lakeside } from './lakes';
import { PlazaLife } from './plaza-life';
import { BUSH_RECIPE, BUS_STOP_RECIPE, CAR_RECIPES, FLOWER_RECIPES, FROND, HYDRANGEA_RECIPE, LAMP_RECIPE, LARGE, LEAF, PALM_RECIPE, PROP, ROCK_RECIPE, TREE, TREE_RECIPES, TUFT_RECIPE } from './recipes';
import { LAB_LOTS } from './lab';
import { LEG, cut, footOf, wayThrough } from './roads';
import { HORIZON, SECTOR, Sectors, lean, sectorAt, type Item, type Placed, type Recipe, type Standing } from './sectors';
import { nameplate, type Nameplate } from './signs';
import { GRASS, RAISED, SIDEWALK, STREET, Surfaces, crosswalks, floorAt } from './surfaces';
import type { Terrain } from './terrain';
import { PHASE_ICONS, TONE_COLORS } from './tones';
import type { RouteUse, Spot, Zone } from './zone';

const BUILDING: KitOptions = { voxel: 0.25 };
/** Les lieux publics gardent le détail de leur façade : perron, colonnes et auvent. */
const LANDMARK: KitOptions = { voxel: 0.25, precise: true };
/** Colonnes, fusée ou quais : un bâtiment de secteur a des recoins où l'on passe, mais cinq blocs suffisent à le dire. */
export const COMPANY: KitOptions = { voxel: 0.25, precise: true, blocks: 5 };

/** Un terrain bâti, dans un secteur visible. */
interface LotState {
  lot: Lot;
  company: Company;
  signature: string;
  building: Building;
  /** Place du bâtiment : son milieu au sol, façade vers `lot.yaw`. */
  place: Matrix4;
  smoke: readonly [number, number, number] | null;
  copies: Copy[];
  /** Pancarte au-dessus du toit : elle s'efface avec le bâtiment. */
  board: Copy;
  colliders: readonly Box[];
  screen: Screen;
  /** La pancarte elle-même, quand le renard est perché derrière. */
  boardScreen: Screen;
  sign: Nameplate | null;
  /** Bâtiment qui sort de terre : un objet à part, le temps de l'animation. */
  rising: { group: Group; growth: number } | null;
}

interface Walker {
  actor: Actor;
  /** Points de passage ; le trajet qui les relie contourne les obstacles. */
  stops: readonly Point[];
  path: readonly Point[];
  next: number;
  wait: number;
  spot: Spot;
  /** Son trajet est à refaire, dès que son quartier est bâti. */
  stale: boolean;
  /** Tombé à l'eau : il nage jusqu'à la terre ferme. */
  swimming?: boolean;
}

interface ScatterOptions extends KitOptions, Pick<Recipe, 'shadow' | 'solid' | 'hides' | 'reach'> {}

export interface Parked extends Point {
  kind: number;
  yaw: number;
}

const SPECIES: readonly Species[] = ['rabbit', 'cat', 'frog', 'bear', 'panda', 'penguin', 'rabbit', 'cat', 'bear', 'frog', 'penguin', 'bear'];
/** Vraies lumières, pour les lampadaires les plus proches ; les autres n'ont que leur halo. */
const LIGHTS = 8;
/** Recherche de chemin : côté d'une case, et de la zone regardée. */
const [CELL, WINDOW] = [0.75, 200];
/** Distance à partir de laquelle un nom se lit, puis celle où on l'oublie. */
const [LEGIBLE, FORGOTTEN] = [95, 150];
/** Autour d'un bâtiment, ce que son apparition change pour les passants. */
const AROUND = 12;
/** Assez près du but : on coupe par les trottoirs au lieu de suivre la rue. */
const SHORTCUT = 55;
/** Sur une rue, on rejoint le tracé quelques pas plus loin plutôt qu'à ses pieds. */
const JOIN = 9;
/** Distance entre deux lampadaires, au moins. */
const APART = 7.5;
/** Distance où la plaque d'une rue apparaît, puis où on l'oublie. */
const [PLAQUE, PLAQUE_GONE] = [80, 125];
/** Autour d'une plaque de rue, rien ne la cache : ni lampadaire, ni arbre. */
const [CLEAR, PLAQUES_APART] = [5, 14];
/** En deçà, deux rues de même nom se contentent d'une plaque. */
const SAME_NAME = 60;
/** Lettres d'une plaque de rue : assez fines pour un nom de ville entier. */
const PLAQUE_LETTERS = [0.0625, 0.05, 0.04];
/** Un habitant ne prépare sa promenade que si le renard n'est pas trop loin. */
const NEARBY = 170;
/** Un jardin commence derrière la rangée de maisons, à cette distance de la rue. */
const YARD_AWAY = 21;
/** Une voiture garée sur dix, environ, n'est pas comme les autres. */
const RARE = 0.1;
/** Marge autour d'un secteur : les plus grands objets dépassent. */
const LATTICE = 5.2;

const BALLOONS: Model = [[-0.7, 3, 0xff6b6b], [0, 3.6, 0x8b5cf6], [0.7, 3.1, 0x5bd1b0]].flatMap(([x, y, color]) => [
  cyl(x / 2, 0, 0, 0.05, y, 0.05, 0xffffff, { turn: [0, 0, -x * 0.22] }),
  ball(x, y, 0, 0.85, 1, 0.85, color),
]);
/** Pancarte au-dessus d'un toit : la couleur de la colonne, le dessin de l'étape. */
const boardOf = (icon: IconId, tone: number): Model => [
  box(0, 0.9, 0, 3.375, 3.375, 0.375, tone, { glow: 'light' }), box(0, 0.5625, 0, 1.6875, 0.375, 0.375, tone, { glow: 'light' }), box(0, 0.1875, 0, 0.9375, 0.375, 0.375, tone, { glow: 'light' }), box(0, 0, 0, 0.1875, 0.1875, 0.375, tone, { glow: 'light' }),
  box(0, 1.275, 0.1875, 2.625, 2.625, 0.1875, 0xfffaf0, { glow: 'light' }),
  ...iconOn(icon, 0.1875, 0, 2.5875 - (iconSize(icon).height * 0.1875) / 2, 0.375, { depth: 1, glow: 'light' }),
];
/** Tapis de la même couleur, de la porte au trottoir. */
const carpet = (tone: number): Model => [box(0, -0.25, 0, 2.5, 0.375, 2.25, mix(tone, 0x2b3347, 0.25)), box(0, -0.25, 0, 2, 0.4, 1.75, tone)];

const sizeOf = ({ applications, rejected, abandoned }: Company): number => applications.length + rejected.length + abandoned.length;

/** Une clé sur un piquet : le terrain attend son entreprise. */
const FOR_RENT: Recipe = { key: 'for-rent', options: PROP, solid: [0.3, 1.8], model: [
  box(0, 0, 0, 0.18, 1.1, 0.18, 0x7a5236), box(0, 0.9, 0.05, 1.7, 1.1, 0.14, 0xf5ead2), box(0, 0.8, 0, 1.9, 1.3, 0.12, 0x7a5236),
  ...iconOn('key', 0.125, 0, 1.12, 0.18),
] };
/** Vrai au bord d'un ponton ou d'un quai qui en touche un autre. */
const crowdedDeck = ({ x, z }: Point): boolean => [...DECKS, ...QUAYS].filter((r) => within(r, x, z, 0.6)).length > 1;
/** Ce qui change l'allure d'un bâtiment. */
const signatureOf = (company: Company): string => `${company.key}|${company.name}|${company.phase}|${company.tone}|${Math.min(sizeOf(company), 4)}|${company.silent}|${company.industry}|${company.brand?.id}`;
/** Corps d'un nageur : son museau dépasse de l'eau. */
const SWIM_DEPTH = WATER_LEVEL - 0.42;
/** De part et d'autre d'un arrêt, personne ne se gare : le bus passe. */
const BUS_ROOM = 22;
const GRAPES_A_DAY = 15;
/** Temps accordé aux travaux pendant que l'on joue, par image, en millisecondes. */
const STREAM = 2.5;

export interface Find extends Point {
  icon: 'grapes' | 'duckling';
}

/** Vrai si ce point est sur l'emprise d'un bâtiment, à `margin` mètres près. */
function onLot({ x: lx, z: lz, yaw }: Lot, x: number, z: number, margin: number): boolean {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const [across, inward] = [(x - lx) * cos - (z - lz) * sin, -(x - lx) * sin - (z - lz) * cos];
  return Math.abs(across) < 6 + margin && inward > -1.2 - margin && inward < 9.4 + margin;
}

/** Cercles déjà occupés, rangés par cases : rien d'autre n'y pousse. */
class Taken {
  private readonly cells = new Map<number, { x: number; z: number; r: number }[]>();

  private *near(x: number, z: number, reach: number): Generator<{ x: number; z: number; r: number }[]> {
    for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++) {
      for (let j = Math.floor((z - reach) / 16); j <= Math.floor((z + reach) / 16); j++) {
        const key = (i + 32_768) * 65_536 + j + 32_768;
        let list = this.cells.get(key);
        if (!list) {
          list = [];
          this.cells.set(key, list);
        }
        yield list;
      }
    }
  }

  add(x: number, z: number, r: number): void {
    for (const list of this.near(x, z, 0)) list.push({ x, z, r });
  }

  hits(x: number, z: number, margin: number): boolean {
    for (const list of this.near(x, z, 9)) if (list.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + margin)) return true;
    return false;
  }
}

const STEPS_ASIDE = [0, 1.5, -1.5, 3, -3].flatMap((dx) => [0, 1.5, -1.5].map((dz) => [dx, dz] as const)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

interface Design {
  building: Building;
  options: KitOptions;
  key: string;
}

/** La ville : décor du centre, un bâtiment par entreprise, habitants et trouvailles. Le reste se bâtit autour du renard. */
export class Town implements Zone {
  readonly root = new Group();
  readonly colliders = new Colliders();
  readonly layout: Layout;
  readonly sectors: Sectors;
  /** Ce qui s'efface entre la caméra et le renard. */
  readonly screens = new SeeThrough();
  /** Heure de la ville, pour l'horloge de la mairie. */
  hour = 10;
  private readonly terrain: Terrain;
  private readonly surfaces: Surfaces;
  private readonly kit: Kit;
  private readonly effects: Effects;
  private readonly scouts: Readonly<Record<RouteUse, Scout>>;
  /** Change dès qu'un obstacle apparaît ou disparaît près de quelqu'un. */
  private version = 0;
  private readonly lotsBySector = new Map<number, Lot[]>();
  private readonly lotsByIndex: ReadonlyMap<number, Lot>;
  private readonly tenants = new Map<number, Company>();
  private readonly addresses = new Map<string, number>();
  private readonly lots = new Map<number, LotState>();
  /** Espaces verts, là où aucune entreprise n'est installée. */
  private readonly greens = new Map<number, { sector: number; standing: readonly Standing[] }>();
  private readonly rising = new Set<LotState>();
  /** Endroits où agir : ceux de toujours, puis ceux des secteurs bâtis. */
  private readonly fixedSpots: Spot[] = [];
  private readonly passing = new Map<string, Spot>();
  private listed: Spot[] | null = null;
  private readonly emblems: { object: Object3D; y: number; motion: 'bob' | 'sway' | 'spin' }[] = [];
  private readonly hands: { object: Object3D; perHour: number }[] = [];
  private readonly pads: Object3D[] = [];
  private readonly owned: (BufferGeometry | CanvasTexture | MeshBasicMaterial)[] = [];
  private readonly walkers: Walker[] = [];
  private readonly keepers: Actor[] = [];
  private planning: Job | null = null;
  private twins: Object3D[] = [];
  private readonly taken = new Taken();
  private readonly posts = new Map<number, Point[]>();
  private readonly lights: { light: PointLight; lamp: Point | null; power: number }[] = [];
  private nearestPosts: readonly Point[] = [];
  private postsAt = -Infinity;
  private halo: MeshBasicMaterial | null = null;
  private haloPlane: PlaneGeometry | null = null;
  private readonly grapes = new Map<number, Object3D>();
  private readonly ducklings = new Map<number, Actor>();
  private readonly floating: { object: Object3D; y: number }[] = [];
  private readonly parked = new Map<string, Parked & { item: Item }>();
  private rides = 0;
  /** Trajets par les rues en cours, pour la ligne jaune et pour le flair. */
  private readonly ways = new Map<RouteUse, readonly Point[]>();
  private readonly streets = new Map<Street, string>();
  /** Où se plante la plaque de chaque rue : choisi une fois pour toutes, avant les arbres et les lampadaires. */
  private readonly plates = new Map<Street, Point & { yaw: number }>();
  private readonly plaques = new Map<Street, { text: string; group: Group; at: Point; box: Box; plates: Nameplate[] }>();
  private plaquesAt = -Infinity;
  private hidden: { grapes: readonly (Point & { y?: number })[]; ducklings: readonly Point[] } | null = null;
  private sage: Actor | null = null;
  private beam: Object3D | null = null;
  private wheel: { rim: Object3D; cabins: Object3D[] } | null = null;
  private smokeIn = 0;
  private readonly chimneys: (readonly [number, number, number])[] = [];
  private readonly day: string;
  /** Le pont mène à l'autre île ; faux tant qu'aucun dossier n'est classé. */
  private open: boolean;
  private life: PlazaLife | null = null;
  private garage: { kind: number; item: Item } | null = null;
  private readonly garageSpots = new Map<string, Spot>();
  readonly stops: readonly BusStop[];
  private barrier: { groups: Group[]; boxes: Box[] } | null = null;

  constructor(kit: Kit, layout: Layout, terrain: Terrain, effects: Effects, day = '', open = true) {
    this.open = open;
    this.kit = kit;
    this.layout = layout;
    this.terrain = terrain;
    this.effects = effects;
    this.day = day;
    this.surfaces = new Surfaces(layout);
    this.stops = stopsOf(layout);
    this.sectors = new Sectors(kit, this.colliders, this.screens, terrain, this.surfaces, { wild: (x0, z0) => this.wild(x0, z0), open: (key) => this.openLots(key), close: (key) => this.closeLots(key) });
    this.root.matrixAutoUpdate = false;
    this.root.add(this.sectors.root);
    const scout = () => new Scout({ size: WINDOW, cell: CELL, cost: (x, z) => this.effort(x, z), version: () => this.version });
    this.scouts = { line: scout(), nose: scout(), walk: scout(), drive: scout() };
    this.lotsByIndex = new Map(layout.lots.map((lot) => [lot.index, lot]));
    for (const lot of layout.lots) {
      const key = sectorAt(lot.x, lot.z);
      const list = this.lotsBySector.get(key);
      if (list) list.push(lot);
      else this.lotsBySector.set(key, [lot]);
    }
  }

  get spots(): readonly Spot[] {
    this.listed ??= [...this.fixedSpots, ...this.passing.values()];
    return this.listed;
  }

  private addSpot(spot: Spot): void {
    this.fixedSpots.push(spot);
    this.listed = null;
  }

  private setPassing(id: string, spot: Spot | null): void {
    if (spot) this.passing.set(id, spot);
    else this.passing.delete(id);
    this.listed = null;
  }

  /** Dresse le plan et le décor du centre, étape par étape : l'écran se redessine entre deux. */
  *build(): Job {
    const steps = [
      this.buildPaving, this.buildServices, this.buildPlaza, this.buildHome, this.buildEsplanade, this.buildPromenade, this.buildBeach, this.buildPort, this.buildPark, this.buildBridge, this.buildCamp, this.buildFinds, this.buildStreets, this.buildGaps, this.buildYards, this.buildLab,
    ];
    for (const step of steps) {
      step.call(this);
      yield;
    }
    this.buildVillagers();
    yield;
    this.buildLights();
  }

  /** Bâtit ce qui se voit autour de ce point, puis les promenades des habitants proches. */
  *raise(p: Point, onProgress?: (done: number) => void): Job {
    yield* this.sectors.around(p, HORIZON, onProgress);
    this.version++;
    yield* this.planWalks(this.walkers.filter((w) => this.close(w, p)));
    for (const state of this.lots.values()) {
      if (state.sign || Math.hypot(state.screen.x - p.x, state.screen.z - p.z) > LEGIBLE) continue;
      this.label(state);
      yield;
    }
  }

  /** Sol sous les pattes : la pente des rues, ou les marches de l'herbe. */
  height(x: number, z: number): number {
    return floorAt(this.surfaces, this.terrain, x, z);
  }

  /** Sol sous ce point, ou le quai qui le recouvre. */
  ground(x: number, z: number): number {
    const h = this.height(x, z);
    return Math.max(h, this.colliders.floor(x, Math.max(h + 0.05, WATER_LEVEL + 0.56), z, 0.3));
  }

  private planAt(x: number): Plan {
    return x < this.layout.bridge.x ? this.layout.far : this.layout.near;
  }

  private get plans(): readonly Plan[] {
    return [this.layout.near, this.layout.far];
  }

  private streetOf(lot: Lot): Street {
    return (lot.index >= FAR_LOTS ? this.layout.far : this.layout.near).streets[lot.street];
  }

  /** Nom de la rue où l'on est ; null hors des rues, ou dans une rue où personne n'habite encore. */
  streetAt(x: number, z: number): string | null {
    const plan = this.planAt(x);
    const foot = plan.nearest({ x, z }, KERB + 5);
    return foot ? this.streets.get(plan.streets[foot.street]) ?? null : null;
  }

  get named(): { name: string; street: Street }[] {
    return [...this.streets].map(([street, name]) => ({ name, street }));
  }

  /** Trottoirs et quais d'abord, puis la rue, l'herbe, et l'eau en dernier. */
  private effort(x: number, z: number): number {
    const ground = this.ground(x, z);
    const wet = ground < WATER_LEVEL;
    if (wet && this.terrain.shore(x, z) > 18) return Infinity;
    const y = wet ? WATER_LEVEL - 0.42 : ground;
    if (!this.colliders.free(x, y, z, 0.72)) return Infinity;
    // On garde ses distances avec les murs, sauf s'il n'y a pas d'autre passage.
    const tight = this.colliders.free(x, y, z, 1) ? 0 : 3;
    if (wet) return 5 + tight;
    const kind = this.surfaces.at(x, z);
    const paved = kind !== GRASS || QUAYS.some((r) => within(r, x, z)) || DECKS.some((r) => within(r, x, z)) || within(this.layout.bridge, x, z);
    return (kind === STREET ? 1.4 : paved ? 1 : 2.2) + tight;
  }

  /** Prochaine étape : le but s'il est tout près, sinon un point de la chaussée, au bout d'un tronçon de rue. */
  leg(from: Point, to: Point, use: RouteUse = 'line'): Point {
    this.ways.delete(use);
    const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
    const direct = gap(from, to);
    // L'île d'essai n'a pas de réseau de rues : on y va tout droit.
    if (this.layout.lab && within(this.layout.lab.ground, from.x, from.z)) return direct <= SHORTCUT ? to : this.openLeg(from, to);
    const driving = use === 'drive';
    if (direct <= SHORTCUT && !driving) return to;
    const way = wayThrough(this.layout, from, to);
    const access = gap(from, way[0]);
    if (!driving) {
      // En pleine campagne, on rejoint d'abord la rue, sauf si le but est dehors aussi.
      const goal = direct <= access + gap(way[way.length - 1], to) ? to : access > LEG ? way[0] : null;
      if (goal) return this.openLeg(from, goal);
    }
    const path = cut(way, LEG);
    this.ways.set(use, path);
    return path[path.length - 1];
  }

  /** Une étape à travers champs, à côté d'un obstacle plutôt que dedans. */
  private openLeg(from: Point, to: Point): Point {
    const far = Math.max(LEG * 0.8, Math.hypot(to.x - from.x, to.z - from.z));
    const next = { x: from.x + ((to.x - from.x) * LEG * 0.8) / far, z: from.z + ((to.z - from.z) * LEG * 0.8) / far };
    let [best, least] = [next, Infinity];
    for (const [dx, dz] of STEPS_ASIDE) {
      const effort = this.effort(next.x + dx, next.z + dz);
      if (effort >= least) continue;
      [best, least] = [{ x: next.x + dx, z: next.z + dz }, effort];
    }
    return best;
  }

  /** Trajet jusqu'à une étape : le long de la rue, ou en contournant les murs quand le but est tout près. */
  route(from: Point, to: Point, budget?: number, use: RouteUse = 'line'): Point[] | null | undefined {
    const way = this.ways.get(use);
    const end = way?.[way.length - 1];
    if (!way || end?.x !== to.x || end.z !== to.z) return this.scouts[use].path(from, to, budget);
    let nearest = 0;
    const far = (p: Point) => Math.hypot(p.x - from.x, p.z - from.z);
    way.forEach((p, i) => { if (far(p) < far(way[nearest])) nearest = i; });
    let next = nearest;
    while (next < way.length - 1 && far(way[next]) < JOIN) next++;
    const rest = way.slice(next);
    if (use === 'drive') return [from, ...rest];
    // À pied, on contourne ce qui sépare le renard de la chaussée.
    const start = this.scouts[use].path(from, rest[0], budget);
    return start && [...start, ...rest.slice(1)];
  }

  /** Là où une voiture s'arrête pour ce but : au milieu de la rue la plus proche. */
  kerb(p: Point): Point {
    return footOf(this.planAt(p.x), p);
  }

  /** Objet à part, qui bouge ou s'efface. */
  private put(model: Model, x: number, z: number, yaw = 0, options: KitOptions = PROP, key?: string, y = 0): Group {
    const object = this.kit.object(model, options, key);
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    this.root.add(object);
    return object;
  }

  /** Objet unique qui arrête le renard, là où sont ses cubes. */
  private solid(model: Model, key: string, x: number, z: number, yaw = 0, options: KitOptions = PROP, y = 0): Group {
    this.colliders.addFootings(this.kit.footings(model, options, key), x, z, yaw, 1, y);
    return this.fixed(model, key, x, z, yaw, options, y);
  }

  /** Objet unique qui ne bougera plus. */
  private fixed(model: Model, key: string, x: number, z: number, yaw: number, options: KitOptions, y = 0): Group {
    const object = this.put(model, x, z, yaw, options, key, y);
    object.updateMatrix();
    object.matrixAutoUpdate = false;
    return object;
  }

  /** Beaucoup d'exemplaires du même objet, inscrits au plan. */
  private scatter(model: Model, key: string, places: readonly Placed[], { shadow, solid, hides, reach, ...options }: ScatterOptions = PROP): void {
    const recipe: Recipe = { key, model, options, shadow, solid, hides, reach };
    this.sow(recipe, places);
  }

  private sow(recipe: Recipe, places: readonly Placed[]): void {
    for (const place of places) this.sectors.plan({ ...place, recipe });
  }

  private buildPaving(): void {
    const slab = ({ x, z, w, d }: Rect, height: number, color: number, deep = 0.4) => box(x, -deep, z, w, deep + height, d, color);
    const planks = DECKS.flatMap(({ x, z, w, d }) => {
      const along = d >= w;
      const [length, width] = along ? [d, w] : [w, d];
      return [
        ...Array.from({ length: Math.floor(length) }, (_, i) => {
          const k = i + 0.5 - length / 2;
          return along ? box(x, -0.2, z + k, width, 0.2 + DECK_TOP, 0.94, i % 2 ? 0xb5835a : 0xa87750) : box(x + k, -0.2, z, 0.94, 0.2 + DECK_TOP, width, i % 2 ? 0xb5835a : 0xa87750);
        }),
        ...Array.from({ length: Math.ceil(length / 6) }, (_, i) => (i + 0.5) * (length / Math.ceil(length / 6)) - length / 2).flatMap((k) =>
          [-1, 1].map((s) => (along ? { x: x + s * (width / 2 - 0.2), z: z + k } : { x: x + k, z: z + s * (width / 2 - 0.2) }))
            // Là où deux pontons se rejoignent, un pieu barrerait le passage.
            .filter((p) => !crowdedDeck(p)).map((p) => cyl(p.x, -4, p.z, 0.5, 4.5, 0.5, 0x7a5236))),
      ];
    });
    // Un bon centimètre entre deux couches : en dessous, elles clignotent.
    const { bridge } = this.layout;
    const dashes = Array.from({ length: Math.floor(bridge.w / 3.6) }, (_, i) => box(bridge.x - bridge.w / 2 + 1.8 + i * 3.6, 0, bridge.z, 1.6, RAISED[STREET] + 0.025, 0.18, 0xf3efe2));
    // De plain-pied avec la rue qui le prolonge : une chaussée, et un trottoir de chaque côté.
    const path = (bridge.d - ROAD) / 2;
    const paths = [-1, 1].map((s): Rect => ({ ...bridge, z: bridge.z + s * ((ROAD + path) / 2), d: path }));
    const layers: Model[] = [
      [-3.75, 3.75].map((x) => slab({ ...ESPLANADE, x, w: 0.5 }, 0.11, 0xc98d6a)),
      // Quais : la dalle, puis un bord plus sombre au ras de l'eau
      QUAYS.flatMap((r) => [slab(r, DECK_TOP, 0xcfc8ba, 4.2), slab({ ...r, w: r.w + 0.5, d: r.d + 0.5 }, DECK_TOP - 0.03, 0x9a958c, 4.2)]),
      planks,
      [...paths.map((r) => slab(r, RAISED[SIDEWALK], 0xd8d0c0, 0.9)), slab({ ...bridge, d: ROAD }, RAISED[STREET], 0x6d7280, 0.9), ...dashes],
    ];
    for (const [geometry, voxel] of [...layers.map((model) => [toGeometry(buildPlain(model)), 0.5] as const), [mosaicGeometry(), 0.25] as const]) {
      this.owned.push(geometry);
      const mesh = new Mesh(geometry, this.kit.material({ voxel }));
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
    }
    // Quais et pontons portent le renard, au-dessus de l'eau.
    for (const { x, z, w, d } of [...QUAYS, ...DECKS]) this.colliders.add(x, z, w, d, DECK_TOP);
    for (const { x, z, w, d } of paths) this.colliders.add(x, z, w, d, RAISED[SIDEWALK]);
    this.colliders.add(bridge.x, bridge.z, bridge.w, ROAD, RAISED[STREET]);
  }

  /** L'île d'essai : chaque chose y a son nom de code. */
  private buildLab(): void {
    const { lab } = this.layout;
    if (!lab) return;
    const { plaza, field, avenue } = lab;
    const name = (text: string, x: number, z: number) => this.sectors.plan({ recipe: labelOf(text), x, z });
    const { items, bikes } = plazaItems();
    const near = ({ x, z }: Point) => Math.max(Math.abs(x), Math.abs(z)) < PLAZA;
    this.settleIn({ items: items.filter(near).map((item) => ({ ...item, x: item.x + plaza.x })), bikes: bikes.filter(near).map((bike) => ({ ...bike, x: bike.x + plaza.x })) });
    this.services(lab.services);
    for (const item of exhibitItems(lab)) this.sectors.plan(item);
    const west = field.x - field.w / 2;
    const people = [...EVERYONE.map((species) => ({ species, industry: null })), ...INDUSTRIES.map((industry) => ({ species: 'cat' as const, industry }))];
    people.forEach(({ species, industry }, i) => {
      const actor = new Actor(this.kit, critter(species, industry), industry ? `${species}:${industry}` : species, i);
      const x = west + i * 5;
      actor.root.position.set(x, 0, 25);
      this.root.add(actor.root);
      this.keepers.push(actor);
      name(industry ?? species, x, 26.4);
    });
    CARS.forEach((_, kind) => {
      const x = west + kind * 5;
      this.park({ x, z: 32, yaw: 0, kind });
      name(`car:${kind}`, x, 35.4);
    });
    this.light(Array.from({ length: Math.floor(avenue.w / 29) }, (_, i) => ({ x: avenue.x - avenue.w / 2 + 14.5 + i * 29, z: (i % 2 ? 1 : -1) * (KERB - 0.6), y: RAISED[SIDEWALK] })));
  }

  /** Dresse un bâtiment public : son volume, ses obstacles et son écran transparent. */
  private erect(building: Building, x: number, z: number, yaw: number): Group {
    const { x: cx, z: cz } = doorstep(x, z, yaw, -building.depth / 2);
    const parts = this.colliders.addFootings(this.kit.footings(building.model, LANDMARK, building.key), cx, cz, yaw);
    const group = this.fixed(building.model, building.key, cx, cz, yaw, LANDMARK);
    this.screens.add({ parts, x: cx, z: cz, hx: building.width / 2, hz: building.depth / 2, yaw, bottom: 0, top: building.height, show: (opacity, order) => this.kit.fade(group, opacity, order) });
    return group;
  }

  private buildServices(): void {
    this.services(SERVICE_SITES);
    const home = SERVICE_SITES.find((s) => s.id === 'home')!;
    this.solid(MAILBOX, 'mailbox', home.x + 3.4, home.z + 2.6);
  }

  private services(sites: readonly ServiceSite[]): void {
    for (const { id, x, z, yaw } of sites) {
      const building = serviceBuilding(id);
      const group = this.erect(building, x, z, yaw);
      this.hang(group, id, building.sign.y, building.sign.z);
      if (building.emblem) {
        const { model, y, z: depth, motion } = building.emblem;
        const object = this.kit.object(model, BUILDING);
        object.position.set(0, y, depth);
        group.add(object);
        this.emblems.push({ object, y, motion });
      }
      if (building.chimney) {
        const { x: sx, y: sy, z: sz } = new Vector3(...building.chimney).applyMatrix4(group.matrix);
        this.chimneys.push([sx, sy, sz]);
      }
      if (id === 'hall') this.clock(group);
      const door = doorstep(x, z, yaw, building.porch ?? 1.7);
      this.addSpot({ id: sites === SERVICE_SITES ? `door-${id}` : `lab-${id}`, ...door, radius: 2.4, action: { type: 'enter', place: { service: id } }, marker: 2.9 });
      this.pad(door.x, door.z, yaw);
    }
  }

  private pad(x: number, z: number, yaw = 0, y = 0.08): void {
    const pad = this.put(PAD, x, z, yaw, { voxel: 0.0625 }, 'pad', y);
    pad.scale.setScalar(1.5);
    this.pads.push(pad);
  }

  /** Enseigne sans un mot : l'icône du lieu en relief, au-dessus de la porte. */
  private hang(group: Group, icon: IconId, y: number, z: number): void {
    const object = this.kit.object([
      box(0, -0.25, -0.125, 2.75, 2.5, 0.25, 0x2b3347), box(0, 0, 0, 2.25, 2, 0.25, 0xf5ead2),
    ], PROP, 'sign');
    object.position.set(0, y, z);
    const voxel = 0.1875;
    const relief = this.kit.object(iconModel(icon, voxel, { depth: 1 }), { voxel }, `sign:${icon}`);
    relief.position.set(iconOffset(icon, voxel), 1 - (iconSize(icon).height * voxel) / 2, 0.16);
    object.add(relief);
    group.add(object);
  }

  /** Les aiguilles de la mairie donnent l'heure de la ville. */
  private clock(group: Group): void {
    for (let i = 0; i < 4; i++) {
      const face = new Group();
      face.position.set(0, 10.4, -0.5);
      face.rotation.y = (i * Math.PI) / 2;
      const center = new Group();
      center.position.z = 2.05;
      for (const [length, width, perHour] of [[0.62, 0.22, 1 / 12], [0.95, 0.14, 1]]) {
        const hand = this.kit.object([box(0, -0.1, 0, width, length + 0.1, 0.1, 0x32313f)], { voxel: 0.0625 });
        center.add(hand);
        this.hands.push({ object: hand, perHour });
      }
      face.add(center);
      group.add(face);
    }
  }

  private buildPlaza(): void {
    this.settleIn(plazaItems());
    this.life = new PlazaLife(this.kit, ({ x, z }) => this.colliders.free(x, 0.1, z, 0.5));
    this.root.add(this.life.root);
    this.sow(BUS_STOP_RECIPE, this.stops);
    for (const stop of this.stops) this.addSpot({ id: `bus-${stop.id}`, ...waitingAt(stop), radius: 1.9, action: { type: 'bus', stop: stop.id }, marker: 3.3 });
    this.market();
  }

  /** Inscrit au plan ce qui se trouve à un endroit précis, et les vélos qui y attendent. */
  private settleIn({ items, bikes }: { items: readonly Item[]; bikes: readonly Ready[] }): void {
    for (const item of items) {
      this.sectors.plan(item);
      this.taken.add(item.x, item.z, 1.2);
    }
    for (const bike of bikes) this.park(bike);
  }

  private buildHome(): void {
    const { x, z, w, d } = HOME_GROUNDS;
    // Rien ne pousse tout seul dans un jardin tenu.
    for (let dx = -w / 2; dx <= w / 2; dx += 3) for (let dz = -d / 2; dz <= d / 2; dz += 3) this.taken.add(x + dx, z + dz, 2.4);
    this.settleIn(homeItems());
    this.addSpot({ id: 'garage', ...GARAGE_STOP, radius: 3.4, action: { type: 'garage', riding: false, stored: false }, marker: 2.6 });
  }

  /** Ce que propose le garage, au volant ou à pied : toujours le même objet pour une même situation. */
  garageSpot(riding: boolean): Spot {
    const stored = this.garage !== null;
    const key = `${riding}:${stored}`;
    let spot = this.garageSpots.get(key);
    if (!spot) {
      spot = { ...this.fixedSpots.find((s) => s.id === 'garage')!, action: { type: 'garage', riding, stored } };
      this.garageSpots.set(key, spot);
    }
    return spot;
  }

  get stored(): number | null {
    return this.garage?.kind ?? null;
  }

  setGarage(kind: number | null): void {
    if (kind === this.stored) return;
    if (this.garage) this.sectors.uproot(this.garage.item);
    this.garage = null;
    if (kind === null) return;
    const item: Item = { ...GARAGE_BAY, yaw: 0, y: 0.13, recipe: CAR_RECIPES[kind] };
    this.sectors.plan(item);
    this.sectors.settle(item);
    this.garage = { kind, item };
  }

  private market(): void {
    const [x, z, yaw] = [MARKET.x, MARKET.z, -Math.PI / 2];
    this.solid(STALL, 'stall', x, z, yaw);
    const merchant = new Actor(this.kit, critter('hedgehog'), 'hedgehog', 2);
    merchant.root.position.set(x - STALL_STEP.z, STALL_STEP.height, z);
    merchant.root.rotation.y = yaw;
    this.root.add(merchant.root);
    const spot: Spot = { id: 'npc-merchant', x: x - 1.9, z, radius: 2.4, action: { type: 'talk', npc: 'merchant' }, marker: 3.7, face: { x: x + 0.4, y: 1.4, z } };
    this.addSpot(spot);
    this.pad(x - 1.9, z);
    this.keepers.push(merchant);
  }

  private buildEsplanade(): void {
    const { z } = ESPLANADE;
    for (const s of [-1, 1]) {
      for (const dz of [-8, 8]) {
        const [x, bz] = [s * 11, z + dz];
        this.solid(flowerbed(9, 10), 'flowerbed', x, bz, 0, LARGE);
        this.scatter(TREES[2], 'tree:2', [-2.6, 2.6].map((k) => ({ x: x + s, z: bz + k, y: 0.45, yaw: k, scale: 0.85 })), { ...TREE, solid: [0.6, 3], hides: [1.4, 3.8] });
        this.sow(HYDRANGEA_RECIPE, [-3.6, -1.8, 0, 1.8, 3.6].map((k) => ({ x: x - s * 3.2, z: bz + k, y: 0.45, yaw: k })));
      }
      this.scatter(BENCH, 'bench', [{ x: s * 5.4, z: z - 11, yaw: -s * (Math.PI / 2) }, { x: s * 5.4, z: z + 5, yaw: -s * (Math.PI / 2) }], { ...PROP, solid: true });
    }
  }

  private buildPromenade(): void {
    this.solid(KIOSK, 'kiosk', 13, 75.4, Math.PI);
    this.scatter(PALM, 'palm', [-21, -14, -7, 7.5, 21, 28].map((x) => ({ x, z: 70.6, yaw: x, scale: 1.25 })), { ...FROND, solid: [0.55, 3] });
    this.scatter(BENCH, 'bench', [-17.5, -10.5, 24.5].map((x) => ({ x, z: 76.6 })), { ...PROP, solid: true });
    const edge = (from: number, to: number, z: number) => Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => ({ x: from + i * 4, z }));
    this.scatter(BOLLARD, 'bollard', [...edge(-22, -6, 78.4), ...edge(6, 14, 78.4), ...edge(22, 30, 78.4), ...edge(37, 89, 87.3)], { ...PROP, solid: true });

    const { x, z } = PIER_HEAD;
    this.solid(WHEEL_STAND, 'wheel-stand', x, z, 0, LARGE, DECK_TOP);
    const rim = this.put(WHEEL_RIM, x, z, 0, LARGE, 'wheel', DECK_TOP + WHEEL.hub);
    const cabins = Array.from({ length: WHEEL.cabins }, (_, i) => this.put(gondola([0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f][i % 4]), x, z, 0, PROP, `gondola:${i % 4}`));
    this.wheel = { rim, cabins };
    this.screens.add({ x, z, hx: 6.5, hz: 1, bottom: 0, top: 14, show: (opacity, order) => [rim, ...cabins].forEach((object) => this.kit.fade(object, opacity, order)) });

    for (const [i, [bx, bz]] of [[14.8, 84], [14.8, 92], [21.2, 87], [21.2, 95.2]].entries()) this.moor(sailboat([0xd9655b, 0x2f5fa8, 0x2f9e8f, 0xf2842b][i]), `sail:${i}`, bx, bz, bx < MARINA[0].x ? 0 : Math.PI, PROP);
    this.scatter(BUOY, 'buoy', [[-34, 90], [38, 104], [-62, 88], [10, 122]].map(([bx, bz]) => ({ x: bx, z: bz, y: WATER_LEVEL })));
  }

  /** Bateau à flot : il monte et descend doucement. */
  private moor(model: Model, key: string, x: number, z: number, yaw: number, options: KitOptions, lift = 0.3): void {
    const y = WATER_LEVEL + lift;
    const object = this.solid(model, key, x, z, yaw, options, y);
    object.matrixAutoUpdate = true;
    this.floating.push({ object, y });
  }

  /** Hauteur du sol si tout ce rectangle est à plat et au sec, sinon null. */
  private level(x: number, z: number, hx: number, hz: number): number | null {
    const h = this.height(x, z);
    if (h < WATER_LEVEL + 0.3) return null;
    for (let dx = -hx; dx <= hx; dx += hx / 2) for (let dz = -hz; dz <= hz; dz += hz / 2) if (this.height(x + dx, z + dz) !== h) return null;
    return h;
  }

  private buildBeach(): void {
    const colors = [0x4a8fbf, 0xf2a03d, 0xd9655b, 0x2f9e8f];
    colors.forEach((color, i) => {
      this.scatter(cabin(color), `cabin:${i}`, [0, 1].map((k) => ({ x: -37 - (i + k * 4) * 3.3, z: 70.4 })), { ...LARGE, solid: true });
      // Le sable descend par marches : chaque parasol et sa serviette tiennent sur une seule.
      const places = [0, 1].flatMap((k): Placed[] => {
        const x = -31 - i * 5.5 - k * 24;
        const depths = Array.from({ length: 11 }, (_, n) => 73.5 + ((n + Math.floor(hash(i, k) * 11)) % 11) * 0.5);
        const z = depths.find((d) => this.level(x + 0.4, d, 1.6, 1.1) !== null);
        return z === undefined ? [] : [{ x, z, y: this.height(x, z) }];
      });
      this.scatter(beachParasol(color), `beach-parasol:${i}`, places, { ...PROP, solid: [0.3, 2] });
      this.scatter(towel(color), `towel:${i}`, places.map((p) => ({ ...p, x: p.x + 1.1 })), { voxel: 0.0625, shadow: false });
    });
    this.scatter(PALM, 'palm', [-27, -33.5, -65.5, -72, -79].map((x) => ({ x, z: 69.8, yaw: x, scale: 1.3 })), { ...FROND, solid: [0.55, 3] });
    for (const item of beachItems(this.layout.town, { level: (x, z, hx, hz) => this.level(x, z, hx, hz) })) {
      this.sectors.plan(item);
      this.taken.add(item.x, item.z, 1.6);
    }
  }

  private buildBridge(): void {
    const { x, z, w, d } = this.layout.bridge;
    const spans = Math.round(w / BRIDGE_SPAN);
    const rails = Array.from({ length: spans }, (_, i) => x - w / 2 + ((i + 0.5) * w) / spans);
    this.scatter(BRIDGE_RAIL, 'bridge-rail', [-1, 1].flatMap((s) => rails.map((rx) => ({ x: rx, z: z + s * (d / 2 - 0.25), y: DECK_TOP }))), { ...PROP, solid: true });
    this.scatter([cyl(0, -4, 0, 1.5, 3.5, 1.5, 0x9a9da6)], 'bridge-pile', rails.filter((_, i) => i % 3 === 1).flatMap((rx) => [-1, 1].map((s) => ({ x: rx, z: z + s * 3.5 }))), LARGE);
    const span = d + 1.5;
    for (const s of [-1, 1]) {
      const group = this.put(bridgeGate(span), x + s * w * 0.21, z, 0, LARGE, 'bridge-gate');
      group.add(this.kit.object(bridgeCables(span), PROP, 'bridge-cables'));
      this.screens.add({ x: x + s * w * 0.21, z, hx: 1.5, hz: span / 2 + 1, bottom: 5.5, top: 11, show: (opacity, order) => this.kit.fade(group, opacity, order) });
      this.light([{ x: x + s * w * 0.4, z: z - 4.6, y: DECK_TOP }, { x: x + s * w * 0.1, z: z + 4.6, y: DECK_TOP }]);
    }
    if (!this.open) this.closeBridge();
  }

  /** Barrière à l'entrée du pont, côté ville, et le panneau qui dit pourquoi. */
  private closeBridge(): void {
    const { x, z, w, d } = this.layout.bridge;
    const at = x + w / 2 - 3;
    const notice = { x: at + 1.5, z: z + 3.6 };
    this.barrier = {
      groups: [this.put(bridgeBarrier(d), at, z, 0, LARGE, 'bridge-barrier', DECK_TOP), this.put(BRIDGE_NOTICE, notice.x, notice.z, Math.PI / 2, PROP, 'bridge-notice', DECK_TOP)],
      // Trop haut pour sauter par-dessus.
      boxes: [this.colliders.add(at, z, 0.75, d, DECK_TOP + 4), this.colliders.add(notice.x, notice.z, 0.4, 2.6, DECK_TOP + 3.8)],
    };
    this.setPassing('bridge', { id: 'bridge', x: at + 2.4, z, y: DECK_TOP, radius: 5.6, action: { type: 'bridge' }, marker: 2.6, face: { x: at, y: DECK_TOP + 1, z } });
  }

  /** Ouvre ou ferme le pont ; `animate` : la barrière part dans un nuage de poussière. */
  setBridge(open: boolean, animate: boolean): void {
    if (open === this.open) return;
    this.open = open;
    if (!open) this.closeBridge();
    else if (this.barrier) {
      const { groups, boxes } = this.barrier;
      if (animate) for (const k of [-4, -2, 0, 2, 4]) this.effects.puff(groups[0].position.x, DECK_TOP + 0.8, groups[0].position.z + k, 0xe8dcc4, 10);
      groups.forEach((group) => this.root.remove(group));
      boxes.forEach((box) => this.colliders.remove(box));
      this.barrier = null;
      this.setPassing('bridge', null);
    }
    this.version++;
  }

  private buildCamp(): void {
    const { x, z } = this.layout.camp;
    const down = (p: Placed): Placed => ({ ...p, y: this.height(p.x, p.z) });
    this.scatter(TENT, 'tent', [{ x: x - 6, z: z - 2, yaw: 1.1 }, { x: x + 0.5, z: z - 5.5, yaw: -0.1 }, { x: x + 6.5, z: z - 1.5, yaw: -1.2 }].map(down), { ...PROP, solid: true });
    this.scatter(LOG, 'log', [{ x: x - 2.8, z: z + 0.4, yaw: 1.3 }, { x: x + 2.9, z: z + 0.6, yaw: -1.3 }, { x, z: z + 3, yaw: 0 }].map(down), { ...PROP, solid: true });
    this.scatter(CRATE, 'crate', [{ x: x + 8.8, z: z + 2.4, yaw: 0.3 }, { x: x - 8.8, z: z + 1.6, yaw: 0.1 }].map(down), { ...PROP, solid: true });
    const y = this.height(x, z);
    this.solid(CAMPFIRE, 'fire', x, z, 0, PROP, y);
    this.chimneys.push([x, y + 1.4, z]);
    this.post({ x, z });
  }

  private buildPort(): void {
    this.moor(CARGO, 'cargo', 66, 92.8, 0, LARGE, 0.5);
    const crane = (x: number) => {
      const group = this.solid(CRANE, 'crane', x, 83.8, 0, LARGE);
      this.screens.add({ x, z: 86, hx: 3.6, hz: 9, bottom: 4, top: 14, show: (opacity, order) => this.kit.fade(group, opacity, order) });
    };
    crane(58);
    crane(75);
    const warehouse = this.solid(WAREHOUSE, 'warehouse', 89, 77.5, 0, LARGE);
    this.screens.add({ x: 89, z: 77.5, hx: 7, hz: 4.5, bottom: 0, top: 7, show: (opacity, order) => this.kit.fade(warehouse, opacity, order) });
    const stacks: readonly [number, readonly (readonly number[])[]][] = [[55, [[0, 2], [1], [3, 5], [4, 0], [2]]], [73, [[1, 3], [5, 2], [0], [4, 1]]]];
    for (const [i, [x, kinds]] of stacks.entries()) {
      const group = this.solid(containers(kinds), `containers:${i}`, x, 73.4, 0, LARGE);
      this.screens.add({ x, z: 73.4, hx: kinds.length * 1.4, hz: 3, bottom: 0, top: 5, show: (opacity, order) => this.kit.fade(group, opacity, order) });
    }
    const lighthouse = this.solid(LIGHTHOUSE, 'lighthouse', LIGHTHOUSE_AT.x, LIGHTHOUSE_AT.z, Math.PI, LARGE);
    this.screens.add({ ...LIGHTHOUSE_AT, hx: 2.2, hz: 2.2, bottom: 0, top: 14, show: (opacity, order) => this.kit.fade(lighthouse, opacity, order) });
    this.beam = new Group();
    this.beam.position.set(LIGHTHOUSE_AT.x, 12.6, LIGHTHOUSE_AT.z);
    for (const s of [1, -1]) {
      const ray = new Mesh(new BoxGeometry(34, 0.5, 1.6).translate(17 * s, 0, 0), new MeshLambertMaterial({ color: 0xfff1c4, emissive: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false }));
      this.owned.push(ray.geometry);
      this.beam.add(ray);
    }
    this.root.add(this.beam);
    const crates = [[48.5, 79.5], [49.6, 79.8], [48.8, 80.8], [66, 80.2], [67.1, 80.4], [82, 83.5]].map(([x, z], i) => ({ x, z, yaw: i % 2 ? 0.12 : 0 }));
    this.scatter(CRATE, 'crate', [...crates, { x: 49, z: 80.1, y: 1, yaw: 0.3 }], { ...PROP, solid: true });
    this.scatter(BARREL, 'barrel', [[52, 81.5], [52.9, 82.1], [84.6, 84.6], [35.6, 86.4]].map(([x, z]) => ({ x, z })), { ...PROP, solid: true });

    const captain = new Actor(this.kit, critter('otter'), 'otter', 3);
    const [cx, cz] = [41.6, 76.6];
    captain.root.position.set(cx, DECK_TOP, cz);
    captain.root.rotation.y = -0.6;
    this.root.add(captain.root);
    this.colliders.add(cx, cz, 0.7, 0.7, 1.4);
    const spot: Spot = { id: 'npc-port', x: cx, z: cz, y: DECK_TOP, radius: 2.8, action: { type: 'talk', npc: 'port' }, marker: 1.9 };
    // Tableau de chargement : importer et exporter
    const sheet = { width: 3.84, height: 2.4, base: 1.1, x: 44.2, z: 82 };
    this.solid([
      ...frame(sheet.width, sheet.height, sheet.base, 0x2f5fa8), ...pair(box(1.6, 0, 0, 0.2, 1, 0.2, 0x7a5236)),
      ...iconOn('import', 0.125, -0.9, 1.7, 0.16),
      ...[0, 1, 2, 3].map((i) => box(0.95, 2.9 - i * 0.4, 0.12, 1.2, 0.14, 0.06, i ? 0xb9bfca : 0x2f5fa8)),
    ], 'import-board', sheet.x, sheet.z, -Math.PI / 2, { voxel: 0.0625 }, DECK_TOP);
    this.addSpot(spot);
    this.addSpot({
      id: 'cargo', x: sheet.x - 1.8, z: sheet.z, y: DECK_TOP, radius: 2, action: { type: 'panel', panel: 'import' }, marker: 4.1,
      surface: { x: sheet.x - 0.32, y: DECK_TOP + sheet.base + sheet.height / 2, z: sheet.z, width: sheet.width, height: sheet.height, yaw: -Math.PI / 2 },
    });
    this.pad(sheet.x - 1.8, sheet.z, 0, 0.14);
    // Une grande ancre annonce le port depuis le boulevard.
    const anchor = this.kit.object(iconModel('port', 0.25), LARGE);
    anchor.position.set(38 + iconOffset('port', 0.25), 0.7, 71);
    this.root.add(anchor);
    this.emblems.push({ object: anchor, y: 0.7, motion: 'sway' });
    this.solid([box(0, 0, 0, 2.5, 0.6, 1.5, 0xb8b1a4)], 'anchor-base', 38, 71, 0, LARGE);
    this.walkers.push({ actor: captain, stops: [], path: [], next: 0, wait: 0, spot, stale: false });
  }

  private buildPark(): void {
    const { x, z, r } = POND;
    this.scatter(REEDS, 'reeds', [0.4, 1.1, 2.6, 3.9, 5.2].map((a) => ({ x: x + Math.cos(a) * (r - 0.6), z: z + Math.sin(a) * (r - 1.4), yaw: a, y: -0.6 })), LEAF);
    this.scatter(LILY, 'lily', [[-2, 1.5], [1.5, -3], [3, 2.4], [-3.4, -1.6]].map(([dx, dz]) => ({ x: x + dx, z: z + dz, y: WATER_LEVEL, yaw: dx })));
    // Le vieux raton laveur prend son bain, une mandarine sur la tête.
    const sage = new Actor(this.kit, critter('raccoon'), 'raccoon', 5);
    const mandarin = this.kit.object(HATS.mandarin, { voxel: 0.0625 }, 'hat:mandarin');
    mandarin.position.set(0, 0.62, 0);
    sage.bone('head').add(mandarin);
    const [sx, sz] = [x + 4.2, z - 1.5];
    sage.root.position.set(sx, WATER_LEVEL - 0.34, sz);
    sage.root.rotation.y = 2;
    sage.root.scale.setScalar(1.25);
    this.root.add(sage.root);
    this.sage = sage;
    this.addSpot({ id: 'npc-sage', x: sx, z: sz, y: WATER_LEVEL, radius: 4.8, action: { type: 'talk', npc: 'sage' }, marker: 2, face: { x: sx, y: 0.3, z: sz } });
    this.scatter(BENCH, 'bench', [{ x: x + 11.4, z: z - 2, yaw: -Math.PI / 2 }, { x: x - 2, z: z - 11, yaw: 0 }], { ...PROP, solid: true });
    const [north, west, east] = [PARK.z - PARK.d / 2, PARK.x - PARK.w / 2, PARK.x + PARK.w / 2];
    const fence: Placed[] = [];
    for (let fx = west + 0.8; fx < east; fx += 1.6) if (Math.abs(fx - PARK.x) > 2.6) fence.push({ x: fx, z: north + 0.4 });
    this.scatter(FENCE, 'fence', fence, { ...PROP, solid: true });
  }

  private light(places: readonly Placed[]): void {
    this.sow(LAMP_RECIPE, places);
    places.forEach((p) => this.post(p));
  }

  private post(p: Point): void {
    const key = sectorAt(p.x, p.z);
    const list = this.posts.get(key);
    if (list) list.push(p);
    else this.posts.set(key, [p]);
  }

  /** Une seule essence par pâté de maisons : verts ou cerisiers en ville, bouleaux d'automne ou sapins sur l'île d'en face. */
  private grove(x: number, z: number): number {
    // De la place à la mer, que des cerisiers.
    if (Math.abs(x) < RING && z > -RING - ROAD && z < SHORE_LINE) return 2;
    const distant = x < this.layout.bridge.x;
    const block = this.planAt(x).blockAt(x, z);
    const draw = hash((block?.rank ?? -1) * 3.7, distant ? 5 : 1, 4);
    return distant ? (draw < 0.4 ? 1 : 3) : draw < 0.62 ? 0 : 2;
  }

  /** Cachettes possibles des raisins et des canetons : rien n'y pousse. */
  private buildFinds(): void {
    const { grapes, ducklings } = this.finders;
    [...grapes, ...ducklings].forEach(({ x, z }) => this.taken.add(x, z, 1.6));
  }

  /** Tirées une seule fois : ensuite, ces places sont prises. */
  private get finders(): NonNullable<Town['hidden']> {
    this.hidden ??= { grapes: this.grapeSpots(), ducklings: this.ducklingSpots() };
    return this.hidden;
  }

  private buildStreets(): void {
    const lamps: Placed[] = [];
    // Le centre d'abord : la place, l'esplanade et les quais gardent leurs lampadaires, les rues s'écartent d'eux.
    for (const s of [-1, 1]) for (const k of [-6, 6]) lamps.push({ x: k, z: s * (PLAZA - 0.9) }, { x: s * (PLAZA - 0.9), z: k });
    for (const x of [-1, 1]) for (const z of [-1, 1]) lamps.push({ x: x * (PLAZA - 0.9), z: z * (PLAZA - 0.9) });
    for (const s of [-1, 1]) lamps.push(...[31, 39, 47, 55].map((z) => ({ x: s * 4.9, z })), { x: s * 1.9, z: 88 }, { x: s * 1.9, z: 101 }, { x: s * 8, z: 124 }, { x: s * 8, z: 112 });
    lamps.push(...[-24, -9.5, 5, 17, 31].map((x) => ({ x, z: 78 })), ...[36, 46.5, 64.5, 81, 98].map((x) => ({ x, z: 79 })), { x: 94, z: 98 }, { x: -46.5, z: 38 });

    const edge = ROAD / 2 + 0.7;
    // Devant une porte ou un abribus, rien ne gêne le passage.
    const doors = [...SERVICE_SITES.map((s) => doorstep(s.x, s.z, s.yaw, 3.5)), ...this.stops];
    const signs = this.choosePlates(doors);
    /** D'où l'on regarde le bus arriver, et ce qu'il y a entre les deux. */
    const filmed = this.stops.flatMap((stop) => [4.5, 8].map((along) => { const p = doorstep(stop.x, stop.z, stop.yaw, 0.5); const heading = headingAt(stop); return { x: p.x + Math.sin(heading) * along, z: p.z + Math.cos(heading) * along }; }));
    /** Vrai si l'on peut planter là : sur un trottoir, loin d'un carrefour, d'une porte et d'une plaque de rue. */
    const clear = (p: Point) => this.surfaces.at(p.x, p.z) === SIDEWALK && this.surfaces.at(p.x, p.z, 0.55) !== STREET && !within(ESPLANADE, p.x, p.z, 1) && !signs.hits(p.x, p.z, 0) && !filmed.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 3.5) && !doors.some((door) => Math.hypot(door.x - p.x, door.z - p.z) < 4.5);
    const dayOf = seedOf(this.day) % 1000;
    for (const plan of this.plans) {
      const origin = plan === this.layout.far ? plan.gate.x : 0;
      for (const street of plan.streets) {
        // Tiré de l'endroit, et non du numéro de la rue : rien ne change quand la ville grandit.
        const [mx, mz] = [street.middle.x - origin, street.middle.z];
        const crossings = street.avenue ? crosswalks(plan, street) : [];
        for (const side of [1, -1] as const) {
          const gates = this.doorsOf(street, side);
          let last = -Infinity;
          let rank = side === 1 ? 0 : 1;
          for (let at = 9; at < street.length - 9; at += 1) {
            if (at - last < SLOT - 1.5 || gates.some((door) => Math.abs(door - at) < 4.4) || crossings.some((c) => Math.abs(c - at) < 3.5)) continue;
            const p = street.beside(at, side * edge);
            if (!clear(p)) continue;
            last = at;
            rank++;
            if (rank % 2 === 0) {
              lamps.push(p);
              continue;
            }
            // L'essence est celle du pâté de maisons d'à côté.
            const garden = street.beside(at, side * (KERB + 6));
            this.sow(TREE_RECIPES[this.grove(garden.x, garden.z)], [{ ...p, y: this.ground(p.x, p.z), yaw: hash(p.x, p.z) * 6, scale: 0.62 + hash(p.z, p.x) * 0.16 }]);
          }
        }
        for (let at = 16; at < street.length - 16; at += SLOT) {
          if (hash(mx + at, mz, 2) > 0.36 || crossings.some((c) => Math.abs(c - at) < 6)) continue;
          // Une seule voiture à cette hauteur de la rue : il reste toujours une file libre.
          const side = hash(mz, mx + at * 3) < 0.5 ? -1 : 1;
          const middle = street.beside(at, 0);
          if (this.stops.some((stop) => Math.hypot(stop.x - middle.x, stop.z - middle.z) < BUS_ROOM)) continue;
          const { ux, uz } = street.at(at);
          const luck = hash(mx + at, mz, dayOf) / RARE;
          const kind = luck < 1 ? RARES[Math.floor(luck * RARES.length)] : Math.floor(hash(mz + at, mx) * CAMARO);
          // On roule à droite : à gauche de la rue, la voiture revient vers nous.
          this.park({ ...street.beside(at, side * 2.4), yaw: Math.atan2(-side * ux, -side * uz), kind });
        }
      }
    }
    // Deux lampadaires ne se touchent jamais : le premier planté reste.
    const planted = new Taken();
    this.light(lamps.filter(({ x, z }) => {
      if (planted.hits(x, z, 0)) return false;
      planted.add(x, z, APART);
      return true;
    }).map((l) => ({ ...l, y: this.ground(l.x, l.z) })));
  }

  /** Portes d'un côté d'une rue, en mètres depuis son début. */
  private doorsOf(street: Street, side: 1 | -1): number[] {
    return street.lots.flatMap((index) => {
      const lot = this.lotsByIndex.get(index)!;
      return lot.side === side ? [lot.at] : [];
    });
  }

  /** Réserve l'endroit de chaque plaque : à l'entrée de la rue, seule, dégagée, et jamais devant une porte. */
  private choosePlates(doors: readonly Point[]): Taken {
    const [signs, apart] = [new Taken(), new Taken()];
    for (const plan of this.plans) {
      for (const street of plan.streets) {
        if (street.lots.length === 0) continue;
        const crossings = street.avenue ? crosswalks(plan, street) : [];
        const gates = { 1: this.doorsOf(street, 1), '-1': this.doorsOf(street, -1) };
        const places = [8.5, 10, 12, 14, 17, 20, 24].flatMap((d) => [d, street.length - d]).filter((at) => at > 8 && at < street.length - 8).flatMap((at) => ([-1, 1] as const).map((side) => ({ at, side })));
        for (const { at, side } of places) {
          const p = street.beside(at, side * (ROAD / 2 + 0.75));
          if (gates[side].some((door) => Math.abs(door - at) < 3.4) || crossings.some((c) => Math.abs(c - at) < 3) || apart.hits(p.x, p.z, 0) || doors.some((door) => Math.hypot(door.x - p.x, door.z - p.z) < 6)) continue;
          if (this.surfaces.at(p.x, p.z) !== SIDEWALK || this.surfaces.at(p.x, p.z, 0.5) === STREET || within(ESPLANADE, p.x, p.z, 1)) continue;
          const { ux, uz } = street.at(at);
          this.plates.set(street, { ...p, yaw: Math.atan2(ux, uz) });
          signs.add(p.x, p.z, CLEAR);
          apart.add(p.x, p.z, PLAQUES_APART);
          break;
        }
      }
    }
    return signs;
  }

  /** Pente du sol, en x puis en z : une voiture ou un halo s'y couche. */
  private slopeAt(x: number, z: number): readonly [number, number] {
    const { terrain } = this;
    return [(terrain.relief(x + 1, z) - terrain.relief(x - 1, z)) / 2, (terrain.relief(x, z + 1) - terrain.relief(x, z - 1)) / 2];
  }

  /** Gare une voiture ; `fresh` : elle vient d'être conduite, et se pose tout de suite. */
  park(car: Parked, fresh = false): string {
    const id = `car-${this.rides++}`;
    const { x, z, yaw, kind } = car;
    const spot: Spot = { id, x, z, y: 0, radius: 2.7, action: { type: 'drive', car: id, ...(BIKES.includes(kind) && { bike: true }) } };
    const item: Item = {
      x, z, yaw, y: this.ground(x, z), slope: this.slopeAt(x, z), recipe: CAR_RECIPES[kind],
      onShow: () => {
        this.setPassing(id, { ...spot, y: item.y });
        return () => this.setPassing(id, null);
      },
    };
    this.parked.set(id, { ...car, item });
    this.sectors.plan(item);
    if (fresh) this.sectors.settle(item);
    this.version++;
    return id;
  }

  /** Prend le volant : la voiture garée disparaît, elle devient celle du renard. */
  unpark(id: string): Parked | null {
    const car = this.parked.get(id);
    if (!car) return null;
    this.sectors.uproot(car.item);
    this.parked.delete(id);
    this.version++;
    return car;
  }

  /** La voiture couche ce qui est tendre sous elle ; rend le nombre de buissons écrasés. */
  trample(x: number, y: number, z: number, radius: number): number {
    let count = 0;
    for (const bush of this.colliders.yielding(x, y, z, radius)) {
      if (!bush.crush?.()) continue;
      this.effects.puff(bush.x, y + 0.4, bush.z, 0x78b552, 7);
      count++;
    }
    return count;
  }

  /** Entre deux façades voisines : une haie, des vélos, des bacs… plutôt qu'un vide. */
  private buildGaps(): void {
    const places: Placed[][] = GAPS.map(() => []);
    const bushes: Placed[] = [];
    for (const plan of this.plans) {
      for (const street of plan.streets) {
        for (const side of [1, -1] as const) {
          const gates = this.doorsOf(street, side);
          for (let i = 1; i < gates.length; i++) {
            // Seulement entre deux bâtiments voisins : ailleurs, c'est un jardin.
            if (gates[i] - gates[i - 1] > SLOT + 3.5) continue;
            const at = (gates[i] + gates[i - 1]) / 2;
            const front = street.beside(at, side * (KERB + 2.4));
            if (!this.free(front.x, front.z, 0)) continue;
            const { ux, uz } = street.at(at);
            const put = (aside: number, yaw: number, scale: number): Placed => {
              const p = street.beside(at, side * (KERB + aside));
              return { ...p, y: this.ground(p.x, p.z), yaw, scale };
            };
            places[Math.floor(hash(front.x, front.z) * GAPS.length)].push(put(2.4, Math.atan2(-side * uz, side * ux), 0.88));
            bushes.push(put(5.4, at, 0.95), put(7.8, at + 1, 1.05));
          }
        }
      }
    }
    for (const rack of places[RACK]) for (const bike of onRack(rack, rack.yaw!, (salt) => hash(rack.x, rack.z, salt))) this.park(bike);
    GAPS.forEach((model, i) => this.scatter(model, `gap:${i}`, places[i], { ...PROP, solid: true, reach: 3 }));
    this.sow(BUSH_RECIPE, bushes.filter(({ x, z }) => this.free(x, z, 0)));
  }

  /** Au milieu des pâtés de maisons : un lac s'il y a la place, des potagers, des balançoires et des arbres autour. */
  private buildYards(): void {
    const places: Placed[][] = YARDS.map(() => []);
    for (const plan of this.plans) {
      for (const block of plan.blocks) {
        const [xs, zs] = [block.corners.map((c) => c.x), block.corners.map((c) => c.z)];
        const [west, north] = [Math.min(...xs), Math.min(...zs)];
        const basin = this.terrain.basin(block);
        if (basin) {
          const banks = { lake: (x: number, z: number) => this.terrain.lake(x, z), ground: (x: number, z: number) => this.ground(x, z) };
          for (const item of lakeside(basin, banks)) {
            this.sectors.plan(item);
            this.taken.add(item.x, item.z, 1.6);
          }
        }
        for (let x = west + SLOT; x < Math.max(...xs); x += SLOT) {
          for (let z = north + SLOT; z < Math.max(...zs); z += SLOT) {
            // Derrière les maisons, jamais entre elles et la rue.
            if (plan.blockAt(x, z) !== block || plan.distance(x, z, YARD_AWAY) < YARD_AWAY) continue;
            const local = x - west + block.rank;
            if (hash(local, z) < 0.6 && this.free(x, z, 1.8)) {
              places[Math.floor(hash(z, local) * YARDS.length)].push({ x, z, y: this.ground(x, z), slope: this.slopeAt(x, z), yaw: hash(z, local, 1) < 0.5 ? 0 : Math.PI });
              this.taken.add(x, z, 4);
            }
            const tree = { x: x + SLOT / 2, z: z + (hash(local, z, 1) - 0.5) * 6, yaw: x, scale: 0.8 + hash(z, local, 2) * 0.3 };
            if (!this.free(tree.x, tree.z, 0.5)) continue;
            this.sow(TREE_RECIPES[this.grove(tree.x, tree.z)], [{ ...tree, y: this.ground(tree.x, tree.z) }]);
            this.taken.add(tree.x, tree.z, 2.4);
          }
        }
      }
    }
    YARDS.forEach((model, i) => this.scatter(model, `yard:${i}`, places[i], { ...PROP, solid: true, reach: 3 }));
  }

  /** Vrai si rien n'est construit ici : on peut y planter un arbre. */
  private free(x: number, z: number, margin: number): boolean {
    if (this.surfaces.at(x, z, margin) !== GRASS || this.terrain.lake(x, z) > -1.2 - margin) return false;
    if ([...QUAYS, ...DECKS, this.layout.bridge].some((r) => within(r, x, z, margin)) || within(ESPLANADE, x, z, margin)) return false;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 + margin) return false;
    if (z > SHORE_LINE - 1 && x < 0 && x > this.layout.town.west) return false;
    if (within(this.layout.camp, x, z) || (Math.abs(x - PARK.x) < 4 && z < 34 && z > 25)) return false;
    if (this.taken.hits(x, z, margin)) return false;
    if (SERVICE_SITES.some((s) => {
      const c = doorstep(s.x, s.z, s.yaw, -4);
      return Math.abs(x - c.x) < 9 + margin && Math.abs(z - c.z) < 9 + margin;
    })) return false;
    return !this.lotsAround(x, z).some((lot) => onLot(lot, x, z, margin + 0.5));
  }

  private lotsAround(x: number, z: number): Lot[] {
    const keys = new Set([-12, 12].flatMap((dx) => [-12, 12].map((dz) => sectorAt(x + dx, z + dz))));
    return [...keys].flatMap((key) => this.lotsBySector.get(key) ?? []);
  }

  /** Arbres, buissons et fleurs d'un secteur : toujours les mêmes, quel que soit le moment où on y arrive. */
  private wild(x0: number, z0: number): Item[] {
    const items: Item[] = [];
    const { terrain, layout } = this;
    if (layout.lab && x0 + SECTOR > layout.lab.ground.x - layout.lab.ground.w / 2) return items;
    const add = (recipe: Recipe, place: Placed) => items.push({ ...place, recipe });
    for (let i = Math.floor(x0 / LATTICE) - 1; i * LATTICE < x0 + SECTOR; i++) {
      for (let j = Math.floor(z0 / LATTICE) - 1; j * LATTICE < z0 + SECTOR; j++) {
        const x = i * LATTICE + hash(i, j) * LATTICE * 0.8;
        const z = j * LATTICE + hash(j, i, 3) * LATTICE * 0.8;
        if (x < x0 || x >= x0 + SECTOR || z < z0 || z >= z0 + SECTOR) continue;
        const shore = terrain.shore(x, z);
        if (shore > -3) continue;
        const r = hash(x, z);
        const y = terrain.height(x, z);
        const s = { x, z, y, yaw: r * 40, scale: 0.8 + hash(z, x) * 0.6 };
        if (shore > -10) {
          if (r < 0.2 && this.free(x, z, 3) && y > WATER_LEVEL + 0.4) add(PALM_RECIPE, s);
          else if (r > 0.93 && this.free(x, z, 2)) add(ROCK_RECIPE, s);
          continue;
        }
        if (!this.free(x, z, 1.4)) continue;
        const wild = terrain.outskirts(x, z) > 2;
        // Dans la campagne, des bois de feuillus et de sapins ; ailleurs, l'essence du pâté de maisons.
        const pines = y - terrain.relief(x, z) > 2.4 || hash(Math.floor(x / 38), Math.floor(z / 38), 9) < 0.5;
        const kind = wild ? (pines ? 1 : x < layout.bridge.x ? 3 : 0) : this.grove(x, z);
        if (r < (wild ? 0.52 : 0.24)) add(TREE_RECIPES[kind], s);
        else if (r < 0.6) add(BUSH_RECIPE, s);
        else if (r < 0.64) add(ROCK_RECIPE, s);
        else if (r < 0.78) add(TUFT_RECIPE, s);
        else if (r < 0.95) {
          const recipe = FLOWER_RECIPES[Math.floor(hash(x) * 2.99)];
          add(recipe, s);
          add(recipe, { ...s, x: x + 0.7, z: z + 0.4 });
          add(recipe, { ...s, x: x - 0.3, z: z + 0.8 });
        }
      }
    }
    return items;
  }

  private buildVillagers(): void {
    const walk = ROAD / 2 + 1.9;
    const loop = (x0: number, x1: number, z0: number, z1: number): Point[] => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
    const { layout } = this;
    const { far: island, near, camp } = layout;
    /** Aller-retour sur les deux trottoirs de la rue la plus proche de ce point. */
    const stroll = (plan: Plan, x: number, z: number): Point[] => {
      const street = plan.streets[footOf(plan, { x, z }).street];
      const [from, to] = [9, street.length - 9];
      return [street.beside(from, walk), street.beside(to, walk), street.beside(to, -walk), street.beside(from, -walk)];
    };
    const tours = [
      loop(-7.5, 7.5, -16, 16), loop(-4.6, 4.6, -4.6, 4.6), loop(-28.6, 28.6, -28.6, 28.6), loop(37, 80, 80, 80.4),
      loop(-18, 20, 73, 77.6), stroll(near, 60, -RING), stroll(near, -60, -RING),
      loop(-1.5, 1.5, 32, 108), stroll(near, 60, -80), loop(-72, -44, 57.2, 66),
      stroll(island, island.gate.x - 40, BOULEVARD), loop(camp.x - 11, camp.x + 11, camp.z + 5.5, camp.z + 6.5),
    ];
    SPECIES.forEach((species, i) => {
      const stops = tours[i % tours.length];
      const actor = new Actor(this.kit, critter(species), species, i * 1.7);
      const [start] = stops;
      actor.root.position.set(start.x, this.ground(start.x, start.z), start.z);
      this.root.add(actor.root);
      const spot: Spot = { id: `villager-${i}`, x: start.x, z: start.z, radius: 2.2, action: { type: 'talk', npc: `villager-${i}` } };
      this.addSpot(spot);
      this.walkers.push({ actor, stops, path: [], next: 0, wait: 0, spot, stale: true });
    });
  }

  private close({ actor, stale }: Walker, { x, z }: Point): boolean {
    return stale && Math.hypot(actor.root.position.x - x, actor.root.position.z - z) < NEARBY;
  }

  /** Relie les points de passage en contournant bâtiments, arbres et voitures. */
  private *planWalks(walkers: readonly Walker[]): Job {
    for (const walker of walkers) {
      const { stops } = walker;
      const fresh = walker.path.length === 0;
      walker.stale = false;
      const path: Point[] = [];
      for (const [i, stop] of stops.entries()) {
        let leg = this.route(stop, stops[(i + 1) % stops.length], 3, 'walk');
        while (leg === undefined) {
          yield;
          leg = this.route(stop, stops[(i + 1) % stops.length], 3, 'walk');
        }
        path.push(...(leg?.slice(1, -1) ?? []));
      }
      const [start] = path;
      if (!start) continue;
      walker.path = path;
      const { position } = walker.actor.root;
      if (fresh) position.set(start.x, this.ground(start.x, start.z), start.z);
      // Le quartier a changé : il reprend son tour au plus près de là où il est.
      const far = (p: Point) => Math.hypot(p.x - position.x, p.z - position.z);
      walker.next = path.reduce((best, p, i) => (far(p) < far(path[best]) ? i : best), 0);
      yield;
    }
  }

  /** Trajets des habitants, pour vérifier qu'ils ne traversent rien. */
  get walks(): readonly (readonly Point[])[] {
    return this.walkers.map((w) => w.path);
  }

  /** Tous les lampadaires, pour vérifier qu'aucun n'en touche un autre. */
  get lamps(): readonly Point[] {
    return [...this.posts.values()].flat();
  }

  /** Place de toutes les plaques de rue, pour vérifier qu'elles se voient. */
  get signposts(): readonly Point[] {
    return [...this.plates.values()];
  }

  /** Chaque lampadaire a son halo au sol, visible de loin ; les plus proches éclairent vraiment. */
  private buildLights(): void {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d')!;
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.35, '#8a8a8a');
    gradient.addColorStop(1, '#000000');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
    const texture = new CanvasTexture(canvas);
    this.haloPlane = new PlaneGeometry(13, 13).rotateX(-Math.PI / 2);
    this.halo = new MeshBasicMaterial({ map: texture, color: new Color(0xffb14a), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.owned.push(texture, this.haloPlane, this.halo);
    for (let i = 0; i < LIGHTS; i++) {
      const light = new PointLight(0xffc46b, 0, 17, 1.4);
      this.lights.push({ light, lamp: null, power: 0 });
      this.root.add(light);
    }
  }

  private shine(dt: number, time: number, night: number, player: Point): void {
    if (this.halo) this.halo.opacity = night * 0.34;
    if (night < 0.05) {
      this.lights.forEach((slot) => { slot.light.intensity = slot.power = 0; });
      return;
    }
    if (time - this.postsAt > 0.25 || time < this.postsAt) {
      this.postsAt = time;
      const keys = new Set([-SECTOR, 0, SECTOR].flatMap((dx) => [-SECTOR, 0, SECTOR].map((dz) => sectorAt(player.x + dx, player.z + dz))));
      this.nearestPosts = [...keys].flatMap((key) => this.posts.get(key) ?? []).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)).slice(0, LIGHTS);
    }
    const nearest = this.nearestPosts;
    const waiting = nearest.filter((lamp) => !this.lights.some((slot) => slot.lamp === lamp));
    for (const slot of this.lights) {
      const kept = slot.lamp !== null && nearest.includes(slot.lamp);
      slot.power = Math.max(0, Math.min(1, slot.power + (kept ? dt : -dt) * 1.6));
      // Une lampe s'éteint tout à fait avant de changer de place : rien ne saute.
      if (!kept && slot.power === 0) {
        slot.lamp = waiting.shift() ?? null;
        if (slot.lamp) slot.light.position.set(slot.lamp.x, this.ground(slot.lamp.x, slot.lamp.z) + 3.3, slot.lamp.z);
      }
      slot.light.intensity = night * 9 * slot.power;
    }
  }

  /** `animate` : les nouveaux bâtiments sortent de terre. Rend les entreprises nouvelles. */
  setCompanies(companies: readonly Company[], addresses: Readonly<Record<string, number>>, animate: boolean): string[] {
    const byLot = new Map(companies.map((company) => [addresses[company.key], company]));
    const opened = animate ? companies.filter((company) => !this.addresses.has(company.key)).map((company) => company.key) : [];
    this.tenants.clear();
    this.addresses.clear();
    for (const [index, company] of byLot) {
      if (!this.lotsByIndex.has(index)) continue;
      this.tenants.set(index, company);
      this.addresses.set(company.key, index);
    }
    this.streets.clear();
    for (const [index, { place }] of this.tenants) if (index < LAB_LOTS) this.streets.set(this.streetOf(this.lotsByIndex.get(index)!), t('Rue {0}', place.label));
    for (const [street, plaque] of this.plaques) if (this.streets.get(street) !== plaque.text) this.unpost(street);
    this.plaquesAt = -Infinity;
    // Seuls les bâtiments déjà dressés sont à refaire : les autres naîtront à jour.
    const changed: Lot[] = [];
    for (const state of [...this.lots.values()]) {
      const company = this.tenants.get(state.lot.index);
      if (company && state.signature === signatureOf(company)) {
        state.company = company;
        continue;
      }
      this.clearLot(state);
      this.fill(state.lot, animate && state.company.key !== company?.key);
      changed.push(state.lot);
    }
    for (const index of [...this.greens.keys()]) {
      if (!this.tenants.has(index)) continue;
      const lot = this.lotsByIndex.get(index)!;
      this.clearGreen(index);
      this.fill(lot, animate);
      changed.push(lot);
    }
    if (changed.length === 0) return opened;
    this.version++;
    for (const walker of this.walkers) if (walker.path.some((p) => changed.some((lot) => Math.abs(p.x - lot.x) < AROUND && Math.abs(p.z - lot.z) < AROUND))) walker.stale = true;
    return opened;
  }

  private *openLots(sector: number): Job {
    for (const lot of this.lotsBySector.get(sector) ?? []) {
      const company = this.tenants.get(lot.index);
      if (company) {
        const design = this.designOf(lot, company);
        yield;
        yield* this.kit.prepare(design.building.model, design.options, design.key);
        // Le temps de le dessiner, l'entreprise a pu changer.
        if (this.tenants.get(lot.index) === company) this.buildLot(lot, company, false, design);
        else this.fill(lot, false);
      } else this.fill(lot, false);
      yield;
    }
    // Le halo de chaque lampadaire, en un seul dessin.
    const { halo, haloPlane } = this;
    if (halo && haloPlane) for (const { x, z } of this.posts.get(sector) ?? []) this.sectors.pools.add('halo', sector, lean(at(x, Math.max(this.ground(x, z), 0) + 0.12, z), this.slopeAt(x, z)), 4, () => ({ geometry: haloPlane, light: haloPlane, material: halo, shadow: false, glow: true }));
  }

  private closeLots(sector: number): void {
    for (const lot of this.lotsBySector.get(sector) ?? []) {
      const state = this.lots.get(lot.index);
      if (state) this.clearLot(state);
      this.clearGreen(lot.index);
    }
  }

  /** Un bâtiment pour l'entreprise de ce terrain ; de la verdure s'il n'y en a pas. */
  private fill(lot: Lot, rising: boolean): void {
    const company = this.tenants.get(lot.index);
    if (company) this.buildLot(lot, company, rising);
    else this.plantLot(lot);
  }

  private plantLot(lot: Lot): void {
    const items = greenery(lot, { ground: (x, z) => this.ground(x, z), grove: (x, z) => this.grove(x, z) });
    if (hash(lot.index, 3) < 0.35) {
      const p = doorstep(lot.x, lot.z, lot.yaw, 0.35);
      const at = { x: p.x + Math.cos(lot.yaw) * 3.4, z: p.z - Math.sin(lot.yaw) * 3.4 };
      const y = this.ground(at.x, at.z);
      items.push({ ...at, y, yaw: lot.yaw, recipe: FOR_RENT });
      this.setPassing(`lot-${lot.index}`, { id: `lot-${lot.index}`, ...doorstep(at.x, at.z, lot.yaw, 1), y, radius: 1.7, action: { type: 'plot' } });
    }
    const sector = sectorAt(lot.x, lot.z);
    this.greens.set(lot.index, { sector, standing: items.map((item) => this.sectors.stand(sector, item)) });
  }

  private clearGreen(index: number): void {
    this.greens.get(index)?.standing.forEach((standing) => this.sectors.lift(standing));
    if (this.greens.delete(index)) this.setPassing(`lot-${index}`, null);
  }

  /** Tapis posé sur le trottoir, couché comme lui sur la pente : il ne s'y enfonce nulle part. */
  private carpetAt(lot: Lot): Matrix4 {
    const { x, z } = doorstep(lot.x, lot.z, lot.yaw, 1.4);
    const slope = this.slopeAt(x, z);
    const middle = this.terrain.relief(x, z);
    let lift = 0;
    for (const along of [-1.1, -0.55, 0, 0.55, 1.1]) {
      for (const across of [-1.25, -0.6, 0, 0.6, 1.25]) {
        const [dx, dz] = [across * Math.cos(lot.yaw) + along * Math.sin(lot.yaw), along * Math.cos(lot.yaw) - across * Math.sin(lot.yaw)];
        // L'herbe avance parfois sous le bord du trottoir : elle compte aussi.
        const floor = Math.max(this.height(x + dx, z + dz), this.terrain.height(x + dx, z + dz));
        lift = Math.max(lift, floor - (middle + slope[0] * dx + slope[1] * dz) - RAISED[SIDEWALK]);
      }
    }
    return lean(at(x, middle + lift, z, lot.yaw), slope);
  }

  /** Le bâtiment d'une entreprise sur ce terrain, et la finesse de ses obstacles. */
  private designOf(lot: Lot, company: Company): Design {
    const building = companyBuilding({ seed: seedOf(company.key), silent: company.silent, size: Math.max(1, sizeOf(company)), district: lot.district, industry: company.industry, brand: company.brand });
    return { building, options: company.industry ? COMPANY : BUILDING, key: `company:${building.key}` };
  }

  private buildLot(lot: Lot, company: Company, rising: boolean, { building, options, key }: Design = this.designOf(lot, company)): void {
    const { x: cx, z: cz } = doorstep(lot.x, lot.z, lot.yaw, -building.depth / 2);
    // Le seuil est de plain-pied avec le trottoir ; derrière, la colline monte ou descend autour des murs.
    const step = doorstep(lot.x, lot.z, lot.yaw, 1);
    const base = this.terrain.relief(step.x, step.z);
    const place = at(cx, base, cz, lot.yaw);
    const parts: { model: Model; options: KitOptions; key: string; matrix: Matrix4 }[] = [{ model: building.model, options, key, matrix: place }];
    const beside = (x: number, y: number, z: number) => new Matrix4().multiplyMatrices(place, new Matrix4().makeTranslation(x, y, z));
    const tone = TONE_COLORS[company.tone];
    const icon = PHASE_ICONS[company.phase];
    if (building.garden) parts.push({ model: ROOF_GARDEN, options: BUILDING, key: 'roof-garden', matrix: beside(...building.garden) });
    parts.push({ model: carpet(tone), options: PROP, key: `carpet:${tone}`, matrix: this.carpetAt(lot) });
    if (company.phase === 'interview' || company.phase === 'offer' || company.phase === 'accepted') parts.push({ model: BALLOONS, options: { ...PROP, motion: 'bob' }, key: 'balloons', matrix: beside(-building.width / 2 - 0.3, 0.4, building.depth / 2 + 0.9) });
    const sector = sectorAt(lot.x, lot.z);
    const copies = parts.map((part) => this.sectors.pools.add(part.key, sector, part.matrix, 4, () => this.kit.piece(part.model, part.options, part.key)));
    const twin = () => {
      const group = new Group();
      for (const part of parts) {
        const object = this.kit.object(part.model, part.options, part.key);
        object.applyMatrix4(part.matrix);
        group.add(object);
      }
      return group;
    };
    const fade = this.sectors.fading(copies, twin);
    const over = building.board ? beside(...building.board).elements : null;
    const boardAt = over ? at(over[12], over[13], over[14]) : at(cx, base + building.height + 0.9, cz);
    const mouth = building.chimney && beside(...building.chimney).elements;
    const volumes = this.colliders.addFootings(this.kit.footings(building.model, options, key), cx, cz, lot.yaw, 1, base);
    const state: LotState = {
      lot, company, signature: signatureOf(company), building, place, copies, sign: null, rising: null, smoke: mouth ? [mouth[12], mouth[13], mouth[14]] : null,
      board: this.sectors.pools.add(`board:${icon}:${tone}`, sector, boardAt, 4, () => this.kit.piece(boardOf(icon, tone), { voxel: 0.1875, motion: 'face' }, `board:${icon}:${tone}`, false)),
      colliders: volumes,
      screen: { parts: volumes, x: cx, z: cz, hx: building.width / 2, hz: building.depth / 2, yaw: lot.yaw, bottom: base, top: base + building.height, show: (opacity, order) => {
        if (state.rising) return;
        fade(opacity, order);
        if (state.sign) this.kit.fade(state.sign.object, opacity, order);
        this.sectors.pools.show(state.board, opacity > 0.6);
      } },
      boardScreen: { x: boardAt.elements[12], z: boardAt.elements[14], hx: 1.7, hz: 1.7, bottom: boardAt.elements[13], top: boardAt.elements[13] + 4.3, show: (opacity) => { if (!state.rising) this.sectors.pools.show(state.board, opacity > 0.6); } },
    };
    this.screens.add(state.screen);
    this.screens.add(state.boardScreen);
    this.lots.set(lot.index, state);
    this.setPassing(`lot-${lot.index}`, {
      id: `lot-${lot.index}`, ...doorstep(lot.x, lot.z, lot.yaw, 1.5), y: base, radius: 2.3, action: { type: 'enter', place: { company: company.key } }, marker: 3.1,
    });
    if (!rising) return;
    // Il sort de terre : un double grandit, puis laisse la place au dessin commun.
    const group = twin();
    const inner = new Group();
    inner.add(...group.children);
    inner.position.set(-cx, -base, -cz);
    const pivot = new Group();
    pivot.add(inner);
    pivot.position.set(cx, base, cz);
    pivot.scale.setScalar(0.001);
    this.root.add(pivot);
    copies.forEach((copy) => this.sectors.pools.show(copy, false));
    this.sectors.pools.show(state.board, false);
    state.rising = { group: pivot, growth: 0 };
    this.rising.add(state);
  }

  private grow(state: LotState, dt: number): void {
    const { rising, screen } = state;
    if (!rising) return;
    rising.growth = Math.min(1, rising.growth + dt / 1.1);
    const t = rising.growth;
    // Rebond à l'arrivée, comme un ressort.
    const spring = 1 - Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
    rising.group.scale.set(1 / Math.max(0.5, spring), Math.max(0.001, spring), 1 / Math.max(0.5, spring));
    if (Math.random() < 0.6) this.effects.puff(screen.x + (Math.random() - 0.5) * screen.hx * 2.4, screen.bottom, screen.z + (Math.random() - 0.5) * screen.hz * 2.4, 0xe8dcc4, 2);
    if (t < 1) return;
    this.settleLot(state);
    this.effects.confetti(screen.x, screen.top, screen.z, 120);
  }

  private settleLot(state: LotState): void {
    if (!state.rising) return;
    this.root.remove(state.rising.group);
    state.rising = null;
    this.rising.delete(state);
    state.copies.forEach((copy) => this.sectors.pools.show(copy, true));
    this.sectors.pools.show(state.board, true);
  }

  /** Pose les plaques des rues proches, et oublie celles qui sont loin : une à la fois. */
  private signpost(time: number, player: Point): void {
    if (time - this.plaquesAt < 0.12 && time >= this.plaquesAt) return;
    this.plaquesAt = time;
    for (const [street, { at: p }] of this.plaques) if (Math.hypot(p.x - player.x, p.z - player.z) > PLAQUE_GONE) this.unpost(street);
    let nearest = PLAQUE;
    let wanted: Street | null = null;
    for (const [street, text] of this.streets) {
      const p = this.plates.get(street);
      if (!p || this.plaques.has(street)) continue;
      const away = Math.hypot(p.x - player.x, p.z - player.z);
      // Une rue qui continue de l'autre côté du carrefour n'a pas besoin de redire son nom.
      if (away >= nearest || [...this.plaques.values()].some((other) => other.text === text && Math.hypot(other.at.x - p.x, other.at.z - p.z) < SAME_NAME)) continue;
      nearest = away;
      wanted = street;
    }
    if (wanted) this.plant(wanted);
  }

  /** À l'entrée de la rue, sur le trottoir : une plaque bleue que l'on lit dans les deux sens. */
  private plant(street: Street): void {
    const text = this.streets.get(street)!;
    const p = this.plates.get(street)!;
    const y = this.ground(p.x, p.z);
    const group = new Group();
    group.add(this.kit.object([cyl(0, 0, 0, 0.14, 3.25, 0.14, 0x37414f), ball(0, 3.2, 0, 0.26, 0.26, 0.26, 0xf2c14e)], PROP, 'plaque-post'));
    const plates = [0, Math.PI].map((turn) => {
      const plate = nameplate(this.kit, text.length > 16 ? text.replace(/-/g, '- ') : text, 3.9, 0x2f7ff0, PLAQUE_LETTERS);
      plate.object.position.set(0, 2.15, 0).applyAxisAngle(new Vector3(0, 1, 0), turn);
      plate.object.translateZ(turn === 0 ? 0.09 : -0.09);
      plate.object.rotation.y = turn;
      group.add(plate.object);
      return plate;
    });
    group.position.set(p.x, y, p.z);
    // De profil dans la rue : on la lit en avançant.
    group.rotation.y = p.yaw;
    this.root.add(group);
    this.plaques.set(street, { text, group, at: p, plates, box: this.colliders.add(p.x, p.z, 0.3, 0.3, y + 3) });
  }

  private unpost(street: Street): void {
    const plaque = this.plaques.get(street);
    if (!plaque) return;
    this.root.remove(plaque.group);
    this.colliders.remove(plaque.box);
    plaque.plates.forEach((plate) => plate.dispose());
    this.plaques.delete(street);
  }

  /** Le nom sur la façade, posé seulement quand on peut le lire : une grande ville en a des milliers. */
  private label(state: LotState): void {
    const { company, building, lot } = state;
    const { y, z, width } = building.sign;
    state.sign = nameplate(this.kit, company.name, width + 0.6, building.accent);
    const { object } = state.sign;
    object.position.set(0, y, z - 0.12);
    object.applyMatrix4(state.place);
    object.rotation.set(0, lot.yaw, 0);
    this.root.add(object);
    // Posé sur une façade déjà transparente, il le devient avec elle à la prochaine image.
    this.screens.refresh(state.screen);
  }

  private unlabel(state: LotState): void {
    if (!state.sign) return;
    this.kit.fade(state.sign.object, 1);
    this.root.remove(state.sign.object);
    state.sign.dispose();
    state.sign = null;
  }

  private clearLot(state: LotState): void {
    this.settleLot(state);
    this.screens.remove(state.screen);
    this.screens.remove(state.boardScreen);
    this.unlabel(state);
    const { pools } = this.sectors;
    state.copies.forEach((copy) => pools.show(copy, false));
    pools.show(state.board, false);
    state.colliders.forEach((box) => this.colliders.remove(box));
    this.setPassing(`lot-${state.lot.index}`, null);
    this.lots.delete(state.lot.index);
  }

  /** Montre un bâtiment et un arbre transparents, le temps de préparer leur dessin : sinon la première transparence saccade. */
  ghosts(on: boolean): void {
    if (on) {
      const [state] = this.lots.values();
      this.twins = [this.kit.object(TREES[0], TREE, 'tree:0'), ...(state ? [this.kit.object(state.building.model, BUILDING, `company:${state.building.key}`)] : [])];
      this.twins.forEach((twin) => {
        this.kit.fade(twin, 0.5);
        this.root.add(twin);
      });
      return;
    }
    this.twins.forEach((twin) => {
      this.root.remove(twin);
      this.kit.fade(twin, 1);
    });
    this.twins = [];
  }

  /** Les mêmes toute la journée ; toutes en ville tant que le pont est fermé. */
  private grapeSpots(): (Point & { y?: number })[] {
    const rand = random(seedOf(this.day));
    const { layout } = this;
    const { town, far, camp } = layout;
    const spots: (Point & { y?: number })[] = [
      this.open ? { x: camp.x + 4, z: camp.z + 5 } : { x: PARK.x + 20, z: PARK.z + 7 }, { x: 49, z: 80.1, y: 2.1 }, { x: 6.5, z: 122, y: DECK_TOP }, { x: 23, z: 100, y: DECK_TOP }, { x: POND.x, z: POND.z, y: -1 }, { x: 94.5, z: 104, y: DECK_TOP },
    ];
    const between = (a: number, b: number) => a + rand() * (b - a);
    const near = { west: Math.max(town.west, -170), east: Math.min(town.east, 170), north: Math.max(town.north, -170) };
    /** Rues du centre : une grappe sur trois s'y cache, au bord du trottoir. */
    const streets = layout.near.streets.filter(({ middle }) => Math.hypot(middle.x, middle.z) < 170);
    while (spots.length < GRAPES_A_DAY) {
      const i = spots.length;
      let spot = { x: 0, z: 13 };
      for (let attempt = 0; attempt < 60; attempt++) {
        if (this.open && i > 12) spot = { x: between(Math.max(far.town.west, far.town.east - 150), far.town.east), z: between(Math.max(far.town.north, BOULEVARD - 110), BOULEVARD + 20) };
        else if (i % 3 === 0) {
          const street = streets[Math.floor(rand() * streets.length)];
          spot = street.beside(between(4, street.length - 4), (rand() - 0.5) * 11);
        } else spot = { x: between(near.west, near.east), z: between(near.north, town.south) };
        if (this.vacant(spot.x, spot.z)) break;
      }
      spots.push(spot);
    }
    return spots;
  }

  /** Vrai si l'on peut se tenir là : ni bâtiment, ni eau. */
  private vacant(x: number, z: number): boolean {
    if (this.terrain.height(x, z) < -0.2) return false;
    if (Math.hypot(x, z) < 5 || this.taken.hits(x, z, 0.5)) return false;
    if (SERVICE_SITES.some((s) => {
      const c = doorstep(s.x, s.z, s.yaw, -4);
      return Math.abs(x - c.x) < 10 && Math.abs(z - c.z) < 10;
    })) return false;
    return !this.lotsAround(x, z).some((lot) => onLot(lot, x, z, 1.5));
  }

  hideGrapes(found: readonly number[]): void {
    this.finders.grapes.forEach(({ x, z, y = this.ground(x, z) }, i) => {
      if (found.includes(i)) return;
      const object = this.kit.object(GRAPES, { voxel: 0.0625 }, 'grapes');
      object.position.set(x, y + 0.45, z);
      object.userData.y = y + 0.45;
      this.root.add(object);
      this.grapes.set(i, object);
    });
  }

  /** Grappe à portée de museau, retirée du décor. */
  takeGrapes(x: number, y: number, z: number): number | null {
    for (const [index, object] of this.grapes) {
      const p = object.position;
      if (Math.hypot(p.x - x, p.z - z) > 1.15 || Math.abs(p.y - y) > 1.8) continue;
      this.root.remove(object);
      this.grapes.delete(index);
      this.effects.sparkle(p.x, p.y, p.z, 0x9a6fd0);
      return index;
    }
    return null;
  }

  private ducklingSpots(): Point[] {
    const { layout } = this;
    const { camp } = layout;
    /** Un coin de jardin, derrière les maisons, au plus près de ce point. */
    const garden = (x: number, z: number): Point => {
      const spots = Array.from({ length: 80 }, (_, i) => ({ x: x + Math.cos(i * 2.4) * Math.sqrt(i) * 5, z: z + Math.sin(i * 2.4) * Math.sqrt(i) * 5 }));
      return spots.find((p) => this.surfaces.at(p.x, p.z, 2) === GRASS && layout.near.blockAt(p.x, p.z) && this.vacant(p.x, p.z)) ?? { x, z };
    };
    return [{ x: POND.x + 9.6, z: POND.z + 3 }, { x: -6, z: 122 }, garden(58, -78), garden(-50, -95), this.open ? { x: camp.x - 9, z: camp.z + 5 } : garden(12, -104)];
  }

  hideDucklings(found: readonly number[]): void {
    this.finders.ducklings.forEach(({ x, z }, index) => {
      if (found.includes(index)) return;
      const actor = new Actor(this.kit, DUCKLING, 'duckling', index * 2);
      const floor = this.ground(x, z);
      actor.root.position.set(x, floor, z);
      actor.root.userData.y = floor;
      actor.root.rotation.y = index * 1.3;
      this.root.add(actor.root);
      this.ducklings.set(index, actor);
      this.setPassing(`duckling-${index}`, { id: `duckling-${index}`, x, z, y: floor, radius: 2, action: { type: 'duckling', index }, marker: 1.1 });
    });
  }

  takeDuckling(index: number): Point | null {
    const actor = this.ducklings.get(index);
    if (!actor) return null;
    this.root.remove(actor.root);
    this.ducklings.delete(index);
    this.setPassing(`duckling-${index}`, null);
    const { x, y, z } = actor.root.position;
    this.effects.sparkle(x, y + 0.5, z, 0xffd84d);
    return { x, z };
  }

  lotOf(company: string): Lot | null {
    const index = this.addresses.get(company);
    return index === undefined ? null : this.lotsByIndex.get(index) ?? null;
  }

  /** Prépare ce qui se dessine, une fois la caméra placée. */
  frame(camera: Camera, player: Point, yaw: number, all = false): void {
    this.kit.view.value = yaw;
    this.sectors.frame(camera, player, all);
  }

  update(dt: number, time: number, player: { x: number; y: number; z: number }, driving = 0): void {
    const before = this.lots.size + this.greens.size;
    this.sectors.stream(player, STREAM);
    this.sectors.regrow(dt, (x, z) => Math.hypot(x - player.x, z - player.z) > (driving === 0 ? 1.8 : 3.4));
    if (this.lots.size + this.greens.size !== before) this.version++;
    if (this.planning) {
      if (advance(this.planning, 3)) this.planning = null;
    } else {
      const walker = this.walkers.find((w) => w.stops.length > 0 && this.close(w, player) && this.sectors.ready(w.actor.root.position, 90));
      if (walker) this.planning = this.planWalks([walker]);
    }
    let unnamed: LotState | null = null;
    let nearest = LEGIBLE;
    for (const state of this.lots.values()) {
      const away = Math.hypot(state.screen.x - player.x, state.screen.z - player.z);
      if (state.sign) {
        if (away > FORGOTTEN) this.unlabel(state);
      } else if (away < nearest && !state.rising) {
        nearest = away;
        unnamed = state;
      }
    }
    if (unnamed) this.label(unnamed);
    this.signpost(time, player);
    for (const state of this.rising) this.grow(state, dt);
    for (const walker of this.walkers) this.walk(walker, dt, time, player, driving);
    for (const keeper of this.keepers) keeper.update(dt, time, { speed: 0, talking: Math.hypot(keeper.root.position.x - player.x, keeper.root.position.z - player.z) < 4 });
    this.ducklings.forEach((actor) => {
      actor.root.position.y = (actor.root.userData.y as number) + Math.max(0, Math.sin(time * 5 + actor.root.position.x)) * 0.22;
      actor.update(dt, time, { speed: 0 });
    });
    this.grapes.forEach((object, i) => {
      object.rotation.y = time * 1.6 + i;
      object.position.y = (object.userData.y as number) + Math.sin(time * 2.2 + i) * 0.12;
    });
    this.emblems.forEach(({ object, y, motion }, i) => {
      if (motion === 'spin') object.rotation.z = time * 0.35;
      else if (motion === 'sway') object.rotation.y = Math.sin(time * 0.9 + i) * 0.22;
      else object.position.y = y + (1 + Math.sin(time * 1.2 + i)) * 0.14;
    });
    for (const { object, perHour } of this.hands) object.rotation.z = -this.hour * perHour * Math.PI * 2;
    this.pads.forEach((pad, i) => pad.scale.setScalar(1.5 + Math.sin(time * 2.4 + i) * 0.1));
    this.sage?.update(dt, time, { speed: 0, swimming: true });
    for (const { object, y } of this.floating) {
      object.position.y = y + Math.sin(time * 0.8) * 0.12;
      object.rotation.z = Math.sin(time * 0.6) * 0.012;
    }
    const night = this.kit.night.value;
    if (this.beam) {
      this.beam.rotation.y = time * 0.5;
      this.beam.children.forEach((ray) => { ((ray as Mesh).material as Lambert).opacity = night * 0.16; });
      this.beam.visible = night > 0.05;
    }
    this.smokeIn -= dt;
    if (this.smokeIn < 0) {
      this.smokeIn = 0.4;
      const smoke = ([x, y, z]: readonly [number, number, number]) => { if (Math.hypot(x - player.x, z - player.z) < 90) this.effects.smoke(x, y, z); };
      this.chimneys.forEach(smoke);
      for (const { smoke: mouth, rising } of this.lots.values()) if (mouth && !rising) smoke(mouth);
    }
    if (this.wheel) {
      const { rim, cabins } = this.wheel;
      rim.rotation.z = time * 0.09;
      cabins.forEach((object, i) => {
        const a = time * 0.09 + (i / cabins.length) * Math.PI * 2;
        object.position.set(rim.position.x + Math.cos(a) * WHEEL.radius, rim.position.y + Math.sin(a) * WHEEL.radius, rim.position.z);
      });
    }
    this.life?.update(dt, time, player);
    this.shine(dt, time, night, player);
  }

  private walk(walker: Walker, dt: number, time: number, player: Point, driving: number): void {
    const { actor, path, spot } = walker;
    const p = actor.root.position;
    const near = Math.hypot(player.x - p.x, player.z - p.z);
    const face = (x: number, z: number, rate: number) => {
      const wanted = Math.atan2(x - p.x, z - p.z);
      actor.root.rotation.y += Math.atan2(Math.sin(wanted - actor.root.rotation.y), Math.cos(wanted - actor.root.rotation.y)) * Math.min(1, dt * rate);
    };
    const wet = this.ground(p.x, p.z) < SWIM_DEPTH;
    if (wet !== (walker.swimming ?? false)) {
      walker.swimming = wet;
      if (near < 60) this.effects.splash(p.x, WATER_LEVEL, p.z);
      // Il reprend sa promenade au plus près, à la nage s'il le faut.
      const away = (point: Point) => Math.hypot(point.x - p.x, point.z - p.z);
      if (wet && path.length > 0) [walker.next, walker.wait] = [path.reduce((best, point, i) => (away(point) < away(path[best]) ? i : best), 0), 0];
    }
    let speed = 0;
    if (Math.abs(driving) > 1 && near < 4.5) {
      // Une voiture arrive : un bond de côté, toujours à temps.
      const step = Math.min(4.5 - near, dt * (6 + Math.abs(driving)));
      const { x, z } = this.colliders.push(p.x + ((p.x - player.x) / Math.max(near, 0.1)) * step, p.y, p.z + ((p.z - player.z) / Math.max(near, 0.1)) * step, 0.3);
      p.set(x, Math.max(this.ground(x, z), SWIM_DEPTH) + 0.25, z);
      speed = 4;
      face(player.x, player.z, 9);
    } else if (near < 3.2 && !wet) face(player.x, player.z, 7);
    else if (path.length > 0) {
      walker.wait -= dt;
      if (walker.wait <= 0) {
        const goal = path[walker.next];
        const distance = Math.hypot(goal.x - p.x, goal.z - p.z);
        if (distance < 0.4) {
          walker.next = (walker.next + 1) % path.length;
          walker.wait = Math.random() < 0.06 ? 1 + Math.random() * 3 : 0;
        } else {
          speed = 1.7;
          face(goal.x, goal.z, 6);
          p.x += ((goal.x - p.x) / distance) * speed * dt;
          p.z += ((goal.z - p.z) / distance) * speed * dt;
        }
      }
    }
    if (near < 60) p.y += (Math.max(this.ground(p.x, p.z), SWIM_DEPTH) - p.y) * Math.min(1, dt * (wet ? 5 : 10));
    spot.x = p.x;
    spot.z = p.z;
    actor.root.visible = near < 220;
    // Loin, un habitant avance sans être animé.
    if (near < 60) actor.update(dt, time, { speed, swimming: wet, talking: near < 2.6 && driving === 0 });
  }

  get finds(): Find[] {
    const at = (icon: Find['icon'], { x, z }: Point): Find => ({ icon, x, z });
    return [...[...this.ducklings.values()].map((a) => at('duckling', a.root.position)), ...[...this.grapes.values()].map((o) => at('grapes', o.position))];
  }

  /** La trouvaille la plus proche, pour le flair du renard. */
  nearestFind(x: number, z: number): Point | null {
    return this.finds.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  }

  dispose(): void {
    [...this.plaques.keys()].forEach((street) => this.unpost(street));
    this.sectors.dispose();
    this.life?.dispose();
    this.owned.forEach((resource) => resource.dispose());
    this.root.clear();
  }
}

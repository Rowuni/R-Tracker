import { Color, Group, MathUtils, Mesh, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Company } from './companies';
import { Actor } from './core/actor';
import { GameAudio } from './core/audio';
import { bikeTop, carBody, drive, FULL, SURGE, type Turbo, turbo } from './core/drive';
import { Effects } from './core/effects';
import { DASH, FLOAT, fly } from './core/flight';
import { Input, type Command, type PadKey } from './core/input';
import { Kit } from './core/kit';
import { ColliderView, FrameClock } from './core/debug';
import { spread, type Job } from './core/job';
import { pace, type Point } from './core/nav';
import { Notebook, notebookRect } from './core/notebook';
import { PageHole } from './core/page-hole';
import { ISO_FOV, ISO_PITCH, aside, blend, distanceOf, ease, facing, heightAt, nearestCorner, positionOf, readable, screenRect, turnBetween, type ScreenRect, type Shot, type Surface } from './core/shot';
import { Trail } from './core/trail';
import { BUS } from './models/bus';
import { BIKES, CAMARO, CARS, RARES } from './models/cars';
import { DUCKLING, HATS, HAT_AT, PROPELLER, PROPELLER_AT, foxRig } from './models/characters';
import { ARROW } from './models/furniture';
import type { Target } from './quests';
import type { Save, TimeMode, ViewMode } from './save';
import type { City } from './world/addresses';
import { ARRIVING, LEAVING, busAlong, doorAt, headingAt, laneAt, waitingAt, type BusStop, type StopId } from './world/buses';
import { GARAGE_EXIT, GARAGE_STOP, MARKET_STOP, roomFor } from './world/hub';
import { PORT_STOP, SERVICE_SITES, WATER_LEVEL, createLayout, doorstep, type Layout } from './world/layout';
import { Room, type RoomData } from './world/room';
import { Sky, Water } from './world/sky';
import { createTerrain, type Terrain } from './world/terrain';
import { Town, type Find } from './world/town';
import type { Action, PanelId, Place, Spot, Zone } from './world/zone';

/** Ce que l'interface demande de montrer. */
export type View =
  /** Une page, sur le tableau, l'écran ou le dossier qui lui correspond ; à défaut, dans le carnet. */
  | { kind: 'page'; panel?: PanelId; application?: string }
  | { kind: 'talk'; spot: string }
  /** Le renard lui-même, pour essayer un chapeau. */
  | { kind: 'self' }
  /** La vitrine des succès, à côté d'un panneau. */
  | { kind: 'shelf' };

export interface EngineEvents {
  onPrompt(action: Action | null): void;
  /** Ce que le moteur ne sait pas faire seul : dialogues et panneaux. */
  onAction(action: Action, spotId: string): void;
  onPlace(place: Place | null): void;
  onCommand(command: Command): void;
  onGrapes(index: number): void;
  /** Où dessiner la page demandée, en pixels ; null : plus de page. */
  onStage(rect: ScreenRect | null): void;
  onDuckling(index: number): void;
  /** Le renard est arrivé là où menait la piste. */
  onArrive(): void;
  onOpened(company: string): void;
  /** Manette, quand une fenêtre est ouverte. */
  onPad(key: PadKey): void;
  /** Une manette sert à jouer ; `id` : son nom, d'après le navigateur. */
  onPadUsed(id: string): void;
  /** Demi-tour : l'eau est trop froide, le vent trop fort, ou l'autre île encore fermée. */
  onFar(why: Limit): void;
  onFly(flying: boolean): void;
  onRide(riding: 'car' | 'bike' | null): void;
  onGarage(kind: number | null): void;
  /** Nom de la rue où l'on vient d'entrer ; null ailleurs. */
  onStreet(name: string | null): void;
}

export type Limit = 'water' | 'wind' | 'bridge';

/** Les adresses, et si le pont mène à l'autre île. */
export interface CityPlan extends City {
  open: boolean;
}

export type Outfit = Pick<Save, 'hat' | 'coat' | 'scarf'>;

/** Mesures affichées par la console. */
export interface Stats {
  fps: number;
  low: number;
  worst: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  pixels: number;
  buildings: number;
  obstacles: number;
  position: { x: number; y: number; z: number };
  hour: number;
  memory: number | null;
}

/** Ce que le joueur a déjà fait, pour le tutoriel : mètres, radians, ou nombre de fois. */
export interface Deeds {
  walked: number;
  ran: number;
  looked: number;
  jumped: number;
  sniffed: number;
}

/** La voiture que conduit le renard. */
interface Ride {
  kind: number;
  root: Group;
  wheels: { hub: Group; tire: Group; front: boolean }[];
  speed: number;
  steer: number;
  spin: number;
  /** Vitesse de pointe du moment : celle d'un vélo dépend de la pente. */
  top: number;
  /** null : un vélo n'en a pas. */
  turbo: Turbo | null;
  pitch: number;
  /** Dévers de la chaussée. */
  roll: number;
}

/** Un trajet en bus : on monte à un arrêt, le rideau tombe, et l'on descend à un autre. */
interface Trip {
  from: BusStop;
  to: BusStop;
  leg: 'leave' | 'arrive';
  /** Secondes depuis le début de cette partie du trajet. */
  time: number;
  bus: Group;
  /** Où se tenait le renard avant de monter. */
  start: Point;
  aboard: boolean;
  /** Le renard est descendu : on joue, et le bus finit de s'éloigner. */
  over: boolean;
}

/** Une ville entière : ce que l'on construit d'un bloc et que l'on échange. */
interface World {
  layout: Layout;
  terrain: Terrain;
  town: Town;
  sky: Sky;
  water: Water;
}

export interface EngineOptions {
  save: Save;
  day: string;
  data: RoomData;
  events: EngineEvents;
}

const WALK = 5.4;
const RUN = 10;
/** Avec les bottes de course. */
const BOOTS = 1.3;
/** Temps accordé à une recherche de chemin, par image, en millisecondes. */
const THINK = 3;
/** Rayon à bâtir avant de lever le rideau, à la descente du bus. */
const ARRIVAL = 170;
/** Au-delà, un trajet se prolonge avant que la traînée ne s'arrête. */
const PROLONG = 45;
const SWIM = 3.8;
/** Jusqu'où l'on s'éloigne du rivage à la nage, puis dans les airs, en mètres. */
const [OFFSHORE, ALOFT] = [20, 75];
/** Temps entre deux appuis sur la touche de saut pour s'envoler, en secondes. */
const DOUBLE_TAP = 0.45;
const JUMP = 8.6;
const GRAVITY = 23;
const RADIUS = 0.48;
/** Une journée de jeu, en secondes. */
const DAY_LENGTH = 14 * 60;
const FIXED_HOURS: Partial<Record<TimeMode, number>> = { day: 11.5, sunset: 19.3, night: 23 };

const ROOM_PITCH = 0.715;
const FOV = 48;
/** Durée d'un mouvement de caméra, en secondes. */
const GLIDE = 0.85;
/** Entre deux personnages qui se parlent. */
const TALK_DISTANCE = 2;
/** Pages qui partagent un même tableau. */
const SAME_PLACE: Partial<Record<PanelId, PanelId>> = { export: 'import', backup: 'import' };
const SCENT_STEP = 1.3;
/** À partir de cette largeur, un tableau laisse au renard la place de s'asseoir à côté. */
const WIDE = 2.5;

/** Ce qui autorise le son dans un navigateur. */
const GESTURES = ['keydown', 'pointerdown'] as const;

/** Le jeu lui-même, sans rien savoir de React : il reçoit des données et annonce ce qui se passe. */
export class Engine {
  readonly audio = new GameAudio();
  readonly player = new Vector3(0, 0, 13);
  layout!: Layout;
  heading = Math.PI;
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(48, 1, 0.1, 900);
  private readonly input: Input;
  private readonly save: Save;
  private readonly kit: Kit;
  private readonly effects: Effects;
  private readonly events: EngineEvents;
  private data: RoomData;
  private readonly notebook: Notebook;
  private readonly hole = new PageHole();
  private actor!: Actor;
  private outfit: Outfit | null = null;
  private hat: Group | null = null;
  private blades: Group | null = null;
  private flying = false;
  private tappedAt = -Infinity;
  /** Recul de la caméra en vol, de 0 à 1. */
  private soar = 0;
  terrain!: Terrain;
  private town!: Town;
  private sky!: Sky;
  private water!: Water;
  private room: Room | null = null;
  private roomKit: Kit | null = null;
  private place: Place | null = null;
  private zone!: Zone;
  private companies: readonly Company[] = [];
  private city: CityPlan = { lots: {}, size: [1, 1], open: true };
  /** Ville plus grande, bâtie en arrière-plan pendant que l'on joue. */
  private works: { job: Job<World>; announce: boolean } | null = null;
  private disposed = false;
  /** Porte par laquelle on est entré : on ressort par là, même si l'entreprise a déménagé entre-temps. */
  private door: { x: number; z: number; yaw: number } | null = null;
  private nose: { from: Point; goal: Point } | null = null;
  /** Étape du trajet en cours de recherche. */
  private seek: { from: Point; to: Point; extend: boolean } | null = null;
  private legEnd: Point | null = null;
  private ride: Ride | null = null;
  private garage: number | null;
  private trip: Trip | null = null;
  /** Voitures rares déjà demandées à la console : la suivante est l'autre. */
  private shownRare = 0;
  /** Mètres roulés depuis le dernier cliquetis de la chaîne. */
  private chain = 0;
  readonly deeds: Deeds = { walked: 0, ran: 0, looked: 0, jumped: 0, sniffed: 0 };
  private readonly boxes = new ColliderView();
  private readonly clock = new FrameClock();
  /** Outils de la console : traverser tout, et courir plus vite. */
  noclip = false;
  private haste = 1;
  /** Regard levé vers le ciel, de 0 à 1, et jusqu'à quand. */
  private gaze = 0;
  private gazeUntil = 0;
  private boots = false;
  private readonly velocity = new Vector3();
  private grounded = true;
  private swimming = false;
  private pace = 0;
  private stepIn = 0;
  private yaw = 0;
  private pitch = 0.27;
  private distance = 9.5;
  /** Recul de la caméra, raccourci par les murs du garage. */
  private leash = 9.5;
  /** Dans une pièce : autour de quoi tourne la caméra, et de combien. */
  private roomYaw = 0;
  private roomPitch = ROOM_PITCH;
  private roomZoom = 1;
  private mode: ViewMode;
  /** Vue isométrique : coin visé, angle affiché et hauteur de décor visible. */
  private corner = Math.PI / 4;
  private isoYaw = Math.PI / 4;
  private isoHeight = 21;
  private view: View | null = null;
  private surface: Surface | null = null;
  /** Tableau ou vitrine à côté duquel le renard s'assoit. */
  private beside: Surface | null = null;
  private booked = false;
  /** Page encore à l'écran pendant qu'elle se range. */
  private wall: Surface | null = null;
  private shelving = false;
  /** Cadrage demandé par la vue, et point de départ du mouvement. */
  private framed: Shot | null = null;
  private shot: Shot;
  private origin: Shot;
  private glide = 1;
  private cinema: Shot | null = null;
  /** Page en place : de 0 (rangée) à 1 (lisible). */
  private shown = 0;
  private stale = false;
  private anchor: HTMLElement | null = null;
  private readonly scent: { x: number; y: number; z: number; at: number; color: number }[] = [];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly focus = new Vector3();
  private time = 0;
  private hour = 10;
  private timeMode: TimeMode;
  private last = 0;
  private frame = 0;
  private paused = false;
  private drawn = 0;
  private spot: Spot | null = null;
  private readonly marker: Group;
  /** Là où mène la traînée jaune. */
  private target: Target | null = null;
  private readonly line = new Trail();
  private lineStale = true;
  private arrived = false;
  private laidAt = -Infinity;
  private walkTo: { x: number; z: number; stuck: number } | null = null;
  private readonly followers: Actor[] = [];
  private readonly trail: Vector3[] = [];
  private readonly day: string;
  private foundGrapes: readonly number[];
  private foundDucklings: readonly number[];
  private warnedAt = -Infinity;
  /** Rue affichée, et prochain moment où la relire. */
  private street: string | null = null;
  private streetAt = -Infinity;
  private transition: { at: number; run: (() => void) | null; ready: () => boolean; settle: () => void } | null = null;
  private readonly veil: HTMLElement;
  private readonly observer: ResizeObserver;
  private frames = { since: 0, count: 0, ratio: 1 };

  constructor(container: HTMLElement, { save, day, data, events }: EngineOptions) {
    this.container = container;
    this.save = save;
    this.events = events;
    this.data = data;
    this.mode = save.view;
    this.day = day;
    this.foundGrapes = save.grapes.day === day ? save.grapes.found : [];
    this.foundDucklings = save.ducklings;
    this.garage = save.garage;
    this.timeMode = save.time;
    this.kit = new Kit();
    this.effects = new Effects();
    this.effects.onRocket = (what) => this.audio.play(what);
    this.notebook = new Notebook(this.kit);
    // Transparent : une page HTML se lit à travers le tableau qui l'affiche.
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x1d2433, 1);
    this.renderer.shadowMap.enabled = save.shadows;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const canvas = this.renderer.domElement;
    canvas.className = 'block size-full touch-none outline-none';
    canvas.tabIndex = -1;
    this.veil = document.createElement('div');
    this.veil.className = 'game-veil';
    container.append(canvas, this.veil);
    this.scene.add(this.effects.object, this.hole.object);

    this.wear(save);

    this.marker = this.kit.object(ARROW, { voxel: 0.09 }, 'arrow');
    this.marker.visible = false;
    this.scene.add(this.marker, this.line.object, this.boxes.object);
    this.shot = this.origin = this.base(0);

    this.input = new Input(canvas, save.keys, (command) => this.command(command), (x, y) => this.tap(x, y), (key) => events.onPad(key), (id) => events.onPadUsed(id));
    this.input.enabled = false;
    this.observer = new ResizeObserver(() => this.resize());
  }

  /** Bâtit la ville sans figer la page, puis prépare la carte graphique : au lever du rideau, tout est prêt. */
  async load(companies: readonly Company[], city: CityPlan, onProgress: (done: number) => void): Promise<boolean> {
    const { save } = this;
    const alive = () => !this.disposed;
    this.companies = companies;
    this.city = city;
    if (save.position) {
      this.player.set(save.position.x, 0, save.position.z);
      this.heading = save.position.yaw;
    }
    let world: World | null = null;
    const layout = createLayout(city.size, city.lab);
    if (layout.lab) {
      this.player.set(layout.lab.plaza.x + 12, 0, layout.lab.plaza.z);
      this.heading = Math.PI / 2;
    }
    const job = this.construct(layout, companies, city, onProgress);
    const whole = (function* build(): Job {
      world = yield* job;
    })();
    if (!(await spread(whole, alive)) || !world) return false;
    this.install(world);
    this.yaw = this.heading + Math.PI;
    this.settle();
    this.focus.copy(this.player);
    this.shot = this.origin = this.base(0);
    for (let i = 0; i < this.foundDucklings.length; i++) this.adopt();

    this.observer.observe(this.container);
    this.resize();
    this.update(0);
    await this.warm();
    if (!alive()) return false;
    onProgress(1);
    document.addEventListener('visibilitychange', this.onVisibility);
    for (const gesture of GESTURES) window.addEventListener(gesture, this.wake);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
    this.input.enabled = !this.paused;
    // Repère pour les tests et les captures.
    (this.renderer.domElement as HTMLCanvasElement & { engine?: Engine }).engine = this;
    return true;
  }

  private *construct(layout: Layout, companies: readonly Company[], { lots }: City, onProgress: (done: number) => void = () => undefined, shift = 0): Job<World> {
    const terrain = createTerrain(layout);
    // Position au large, sur l'île fermée, ou dans une ville qui a changé de forme : on repart de la place.
    if (!this.town && (terrain.shore(this.player.x, this.player.z) > 8 || (!this.city.open && this.player.x < layout.bridge.x))) {
      this.player.set(0, 0, 13);
      this.heading = Math.PI;
    }
    const town = new Town(this.kit, layout, terrain, this.effects, this.day, this.city.open);
    town.setCompanies(companies, lots, false);
    yield* town.build();
    town.setGarage(this.garage);
    town.hideGrapes(this.foundGrapes);
    town.hideDucklings(this.foundDucklings);
    onProgress(0.12);
    const { x, z } = this.outside;
    const center = { x: x + (x < layout.town.west - 60 ? shift : 0), z };
    yield* town.raise(center, (done) => onProgress(0.12 + done * 0.76));
    const water = new Water(terrain, center);
    yield;
    const sky = new Sky(this.kit);
    sky.shadows(this.renderer.shadowMap.enabled);
    onProgress(0.9);
    return { layout, terrain, town, sky, water };
  }

  private install({ layout, terrain, town, sky, water }: World): void {
    this.layout = layout;
    this.terrain = terrain;
    this.town = town;
    this.sky = sky;
    this.water = water;
    this.zone = this.room ?? town;
    this.scene.add(town.root, sky.root, water.mesh);
    if (!this.room) sky.attach(this.scene);
    town.root.visible = sky.root.visible = water.mesh.visible = this.room === null;
  }

  /** Dessine tout une fois, hors champ compris : la carte graphique a tout avant que l'on joue. */
  private async warm(): Promise<void> {
    const { scene, camera, renderer } = this;
    this.town.ghosts(true);
    // Tout ce qui est bâti, même derrière la caméra.
    this.town.frame(camera, this.player, this.shot.yaw, true);
    const hidden: Mesh[] = [];
    scene.traverse((o) => {
      if (!(o instanceof Mesh) || !o.frustumCulled) return;
      o.frustumCulled = false;
      hidden.push(o);
    });
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      // Compilation anticipée impossible : elle se fera au premier dessin.
    }
    if (!this.disposed) renderer.render(scene, camera);
    hidden.forEach((mesh) => { mesh.frustumCulled = true; });
    this.town.ghosts(false);
  }

  private demolish(): void {
    if (!this.town) return;
    this.scene.remove(this.town.root, this.sky.root, this.water.mesh);
    this.town.dispose();
    this.sky.dispose();
    this.water.dispose();
  }

  /** `announce` : montre les nouvelles entreprises en train d'apparaître. */
  setCompanies(companies: readonly Company[], city: CityPlan, announce: boolean): void {
    const [before, addresses] = [this.companies, this.city];
    this.companies = companies;
    this.city = city;
    const layout = createLayout(city.size, city.lab);
    if (layout.id !== this.layout.id) {
      // Les anciennes entreprises d'abord : les nouvelles sortiront de terre une fois la ville échangée.
      const shift = layout.far.town.east - this.layout.far.town.east;
      this.works = { job: announce ? this.construct(layout, before, addresses, undefined, shift) : this.construct(layout, companies, city, undefined, shift), announce };
    } else this.works = null;
    if (city.open !== addresses.open) {
      this.town.setBridge(city.open, announce);
      if (city.open && announce) this.audio.play('build');
      if (!city.open && !this.room) this.settle();
      this.lineStale = true;
    }
    this.populate(announce);
  }

  private populate(announce: boolean): void {
    const opened = this.town.setCompanies(this.companies, this.city.lots, announce);
    if (opened.length > 0) {
      this.audio.play('build');
      this.events.onOpened(opened[0]);
    }
    this.lineStale = true;
    // Bâtiment apparu à l'endroit où se trouve le joueur.
    if (this.room === null && !this.flying) this.settle();
  }

  /** Avance les travaux d'agrandissement ; à la fin, la nouvelle ville remplace l'ancienne. */
  private expand(): void {
    const { works } = this;
    if (!works) return;
    const until = performance.now() + 5;
    do {
      const step = works.job.next();
      if (!step.done) continue;
      this.works = null;
      const shift = step.value.layout.far.town.east - this.layout.far.town.east;
      // L'île d'en face s'écarte quand la ville grandit : on se déplace avec elle.
      const follow = (p: Point) => { if (p.x < this.layout.town.west - 60) p.x += shift; };
      this.demolish();
      this.endTrip();
      this.hopOff(false);
      if (!this.room) {
        follow(this.player);
        this.followers.forEach((duck) => follow(duck.root.position));
        this.trail.length = 0;
      }
      if (this.door) this.door = { ...this.door, x: this.door.x + (this.door.x < this.layout.town.west - 60 ? shift : 0) };
      this.walkTo = null;
      this.setSpot(null);
      this.install(step.value);
      this.populate(works.announce);
      return;
    } while (performance.now() < until);
  }

  /** La pièce suit le suivi ; pendant une lecture, elle attend que la page soit refermée. */
  refreshRoom(data: RoomData): void {
    this.data = data;
    if (this.view) this.stale = true;
    else this.rebuildRoom();
  }

  private rebuildRoom(): void {
    this.stale = false;
    const { place } = this;
    if (!place) return;
    if ('company' in place && !this.companies.some((c) => c.key === place.company)) {
      this.leave();
      return;
    }
    const { x, z } = this.player;
    const desks = this.room?.desks;
    this.openRoom(place);
    this.player.set(x, 0, z);
    // Un dossier refusé ou abandonné part à l'accueil : son bureau disparaît dans un nuage de poussière.
    desks?.forEach((desk, id) => { if (!this.room?.desks.has(id)) this.effects.puff(desk.x, 0.6, desk.z, 0xe8dcc4, 26); });
    this.settle();
  }

  private settle(): void {
    // L'autre île vient de se refermer : une autre recherche, ou une base d'essai.
    if (!this.room && !this.city.open && this.player.x < this.layout.bridge.x) this.player.set(0, 0, 13);
    this.setFlying(false);
    const { x, z } = this.zone.colliders.pushBody(this.player.x, this.player.y, this.player.z, this.heading);
    this.player.x = x;
    this.player.z = z;
    this.player.y = Math.max(this.zone.height(x, z), this.zone.colliders.floor(x, this.player.y + 0.5, z, RADIUS), WATER_LEVEL - 0.42);
    this.velocity.set(0, 0, 0);
    this.focus.copy(this.player);
  }

  wear({ hat, coat, scarf }: Outfit): void {
    const { outfit } = this;
    if (outfit && outfit.hat === hat && outfit.coat === coat && outfit.scarf === scarf) return;
    if (!outfit || outfit.coat !== coat || outfit.scarf !== scarf) {
      if (outfit) this.actor.root.removeFromParent();
      this.actor = new Actor(this.kit, foxRig(coat, scarf), `fox:${coat}:${scarf}`);
      (this.ride?.root ?? this.scene).add(this.actor.root);
      this.hat = null;
    }
    this.outfit = { hat, coat, scarf };
    if (this.hat) this.actor.bone('head').remove(this.hat);
    this.hat = this.kit.object(HATS[hat], { voxel: 0.0625 }, `hat:${hat}`);
    this.hat.position.set(...HAT_AT);
    this.actor.bone('head').add(this.hat);
    this.blades = null;
    if (hat === 'propeller') {
      this.blades = this.kit.object(PROPELLER, { voxel: 0.0625 }, 'propeller');
      this.blades.position.set(...PROPELLER_AT);
      this.hat.add(this.blades);
    } else this.setFlying(false);
  }

  private setFlying(flying: boolean): void {
    if (flying === this.flying) return;
    this.flying = flying;
    if (!flying) this.audio.propeller(null);
    this.events.onFly(flying);
  }

  configure({ sound, music, shadows, time, keys, owned }: Pick<Save, 'sound' | 'music' | 'shadows' | 'time' | 'keys' | 'owned'>): void {
    this.input.bind(keys);
    this.boots = owned.includes('boots');
    this.audio.configure({ sound, music });
    this.timeMode = time;
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.sky.shadows(shadows);
      this.scene.traverse((o) => {
        if (o instanceof Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true;
      });
    }
  }

  /** Une fenêtre est ouverte : le décor continue, le joueur ne répond plus. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.enabled = !paused && this.town !== undefined;
    if (paused) {
      this.walkTo = null;
      this.input.release();
    } else this.renderer.domElement.focus({ preventScroll: true });
  }

  private readonly onVisibility = (): void => {
    this.audio.suspend(document.hidden);
    this.last = performance.now();
  };

  /** Le premier geste suffit à lancer la musique, même si l'on ne fait que marcher. */
  private readonly wake = (): void => this.audio.unlock();

  /** Change de sujet : la caméra glisse vers lui, le monde continue. */
  show(view: View | null): void {
    if (JSON.stringify(view) === JSON.stringify(this.view)) return;
    const wasPage = this.view?.kind === 'page';
    this.view = view;
    if (!this.zone) return;
    this.origin = this.shot;
    this.glide = this.calm.matches ? 1 : 0;
    this.audio.soften(view?.kind === 'page');
    const before = { surface: this.surface, booked: this.booked };
    if (view?.kind === 'page' && !wasPage) this.audio.play('paper');
    this.stage();
    if (view?.kind === 'page') {
      this.wall = this.surface;
      this.shelving = this.booked;
      // Une autre surface : la page s'y déroule à nouveau.
      if (before.booked !== this.booked || before.surface?.x !== this.surface?.x || before.surface?.z !== this.surface?.z) this.shown = 0;
    }
    if (!view && this.stale) this.rebuildRoom();
  }

  setMode(mode: ViewMode): void {
    if (mode === this.mode) return;
    this.origin = this.shot;
    this.glide = this.calm.matches ? 1 : 0;
    this.mode = mode;
    if (mode === 'iso') this.corner = this.isoYaw = nearestCorner(this.yaw);
    else this.yaw = this.heading + Math.PI;
    this.stage();
  }

  /** Bulle d'action, posée sur l'objet concerné à chaque image. */
  follow(element: HTMLElement | null): void {
    this.anchor = element;
    this.placeAnchor();
  }

  private get screen(): { width: number; height: number } {
    return { width: this.container.clientWidth || 1, height: this.container.clientHeight || 1 };
  }

  private get aspect(): number {
    return this.screen.width / this.screen.height;
  }

  /** Cherche où montrer la vue demandée, et l'annonce. */
  private stage(): void {
    const { view, screen, aspect } = this;
    this.surface = null;
    this.beside = null;
    this.framed = null;
    this.booked = false;
    if (view?.kind === 'page') {
      const surface = this.surfaceOf(view);
      if (surface) {
        const shot = facing(surface, aspect, FOV);
        const rect = screenRect(surface, shot.height, screen);
        if (readable(rect)) {
          this.surface = surface;
          this.beside = surface.width < WIDE ? null : surface;
          this.framed = shot;
          this.events.onStage(rect);
          return;
        }
      }
      const rect = notebookRect(screen);
      this.booked = true;
      this.notebook.place(rect, screen);
      this.events.onStage(rect);
      return;
    }
    this.events.onStage(null);
    if (view?.kind === 'talk') this.framed = this.talkShot(view.spot);
    else if (view?.kind === 'self') this.framed = this.selfShot();
    else if (view?.kind === 'shelf') {
      const surface = this.zone.spots.find((s) => s.action.type === 'panel' && s.action.panel === 'trophies')?.surface;
      this.beside = surface ?? null;
      if (surface) this.framed = aside({ ...facing(surface, Math.max(aspect, 1), FOV), height: surface.height * 1.3 }, aspect);
    }
  }

  private surfaceOf({ panel, application }: { panel?: PanelId; application?: string }): Surface | null {
    const wanted = panel && (SAME_PLACE[panel] ?? panel);
    const near = this.zone.spots
      .filter(({ surface, action }) => surface && ((action.type === 'panel' && action.panel === wanted) || (action.type === 'application' && action.id === application)))
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.z - this.player.z) - Math.hypot(b.x - this.player.x, b.z - this.player.z))[0];
    // D'un bout à l'autre de la ville, le carnet est plus rapide.
    return near && Math.hypot(near.x - this.player.x, near.z - this.player.z) < 26 ? near.surface! : null;
  }

  /** Plan rapproché de deux personnages, la bulle de dialogue en dessous. */
  private talkShot(id: string): Shot | null {
    const spot = this.zone.spots.find((s) => s.id === id);
    if (!spot) return null;
    const face = spot.face ?? { x: spot.x, y: (spot.y ?? 0) + 1, z: spot.z };
    const middle = { x: (face.x + this.player.x) / 2, z: (face.z + this.player.z) / 2 };
    const height = Math.max(3.1, Math.hypot(face.x - this.player.x, face.z - this.player.z) * 1.15) * (this.aspect < 1 ? 1.35 : 1);
    const subject = { ...middle, y: Math.max(face.y, this.player.y + 0.9) - height * 0.17 };
    if (this.mode === 'iso') return { ...subject, yaw: this.isoYaw, pitch: ISO_PITCH, height: height * 1.8, fov: ISO_FOV };
    // De profil : le renard ne cache pas son interlocuteur. Murs et bâtiments gênants s'effacent.
    const side = Math.atan2(face.x - this.player.x, face.z - this.player.z) + Math.PI / 2;
    const now = this.room ? this.roomYaw : this.yaw;
    const profile = Math.abs(turnBetween(now, side)) < Math.PI / 2 ? side : side + Math.PI;
    if (spot.view !== undefined) return { ...subject, yaw: spot.view, pitch: 0.2, height, fov: FOV };
    // Fenêtre étroite : presque dans l'axe, pour que les deux tiennent dans la largeur.
    const angle = this.aspect < 1 ? 0.95 : this.room ? 0.45 : 0;
    const yaw = profile + Math.sign(turnBetween(profile, side + Math.PI / 2)) * angle;
    return { ...subject, yaw, pitch: this.room ? 0.24 : 0.14, height: height * (this.room ? 1.1 : 1), fov: FOV };
  }

  private selfShot(): Shot {
    if (this.room) this.heading = 0.25;
    const { x, y, z } = this.player;
    const yaw = this.heading + (this.room ? -0.1 : 0.35);
    return aside({ x, y: y + 0.95, z, yaw, pitch: 0.12, height: 2.7, fov: FOV }, this.aspect);
  }

  /** Cadrage du jeu ; pendant un feu d'artifice, la caméra lève les yeux. */
  private base(dt: number): Shot {
    this.gaze += ((!this.room && this.time < this.gazeUntil ? 1 : 0) - this.gaze) * Math.min(1, dt * 2.6);
    const shot = this.standard(dt);
    if (this.gaze < 0.004) return shot;
    return { ...shot, y: shot.y + this.gaze * (this.mode === 'iso' ? 7 : 5.5), pitch: this.mode === 'iso' ? shot.pitch : MathUtils.lerp(shot.pitch, 0.02, this.gaze), height: shot.height * (1 + this.gaze * 0.6) };
  }

  private standard(dt: number): Shot {
    const { input, focus, aspect } = this;
    const [dyaw, dpitch, dzoom] = input ? [input.yaw, input.pitch, input.zoom] : [0, 0, 0];
    if (input) input.yaw = input.pitch = input.zoom = 0;
    this.deeds.looked += Math.abs(dyaw);
    if (this.mode === 'iso') return this.isoShot(dt, dyaw, dzoom);
    if (this.room) {
      this.roomYaw += dyaw;
      this.roomPitch = MathUtils.clamp(this.roomPitch + dpitch, 0.28, 1.2);
      this.roomZoom = MathUtils.clamp(this.roomZoom + dzoom * 0.06, 0.5, 1.15);
      const across = Math.abs(Math.sin(this.roomYaw));
      const [wide, deep] = [this.room.width * (1 - across) + this.room.depth * across, this.room.depth * (1 - across) + this.room.width * across];
      const span = (Math.max(wide / Math.max(aspect, 0.7), deep * 0.86) + 4.5) * this.roomZoom;
      const fov = aspect < 1 ? 60 : FOV;
      const close = 1 + (1 - this.roomZoom) * 1.2;
      return { x: focus.x * 0.4 * close, y: 1.35, z: focus.z * 0.35 * close - 0.3 * Math.cos(this.roomYaw), yaw: this.roomYaw, pitch: this.roomPitch, height: heightAt(span * 1.22, fov), fov };
    }
    this.yaw += dyaw;
    this.pitch = MathUtils.clamp(this.pitch + dpitch, 0.06, 1.25);
    this.distance = MathUtils.clamp(this.distance + dzoom, 4, 24);
    // La caméra repasse doucement derrière le joueur, sauf s'il vient de la tourner.
    const speed = Math.abs(this.ride?.speed ?? 0);
    if ((this.pace > 1.5 || speed > 1.5) && performance.now() - input.lastLook > (this.ride ? 900 : 1800)) {
      const behind = turnBetween(this.yaw, this.heading + Math.PI);
      if (this.ride || Math.abs(behind) < 2.6) this.yaw += behind * Math.min(1, dt * (this.ride ? 3.2 : 0.75));
    }
    // La vitesse élargit la vue.
    const fov = (aspect < 1 ? 60 : FOV) + Math.min(14, speed * 0.42);
    if (this.ride) return { x: focus.x, y: focus.y + 1.6, z: focus.z, yaw: this.yaw, pitch: this.pitch, height: heightAt(Math.max(this.distance, CARS[this.ride.kind].bike ? 6.5 : 8.5), fov), fov };
    // En vol, un peu de recul : on voit la ville sous ses pattes.
    this.soar += ((this.flying ? 1 : 0) - this.soar) * Math.min(1, dt * 1.8);
    return { x: focus.x, y: focus.y + 1.35, z: focus.z, yaw: this.yaw, pitch: this.pitch, height: heightAt(this.leashed(dt, this.distance * (1 + this.soar * 0.35)), fov), fov };
  }

  /** Dans le garage, la caméra reste entre ses murs au lieu de les traverser. */
  private leashed(dt: number, wanted: number): number {
    const room = roomFor(this.player, this.focus.y + 1.35, this.yaw, this.pitch);
    this.leash += (Math.min(wanted, room) - this.leash) * Math.min(1, dt * (room < Infinity ? 12 : 5));
    // Dehors, le recul choisi s'applique tout de suite.
    if (room === Infinity && wanted - this.leash < 0.05) this.leash = wanted;
    return this.leash;
  }

  private isoShot(dt: number, dyaw: number, dzoom: number): Shot {
    this.isoYaw += dyaw;
    if (this.input?.dragging) this.corner = nearestCorner(this.isoYaw);
    else this.isoYaw += turnBetween(this.isoYaw, this.corner) * Math.min(1, dt * 7);
    this.isoHeight = MathUtils.clamp(this.isoHeight + dzoom * 1.6, 9, 46);
    const tall = this.aspect < 1 ? 1.35 : 1;
    const { focus, room } = this;
    if (!room) return { x: focus.x, y: focus.y + 0.8, z: focus.z, yaw: this.isoYaw, pitch: ISO_PITCH, height: this.isoHeight * tall, fov: ISO_FOV };
    const span = (room.width + room.depth) * Math.SQRT1_2;
    return { x: focus.x * 0.3, y: 1, z: focus.z * 0.3, yaw: this.isoYaw, pitch: ISO_PITCH, height: Math.max(span / this.aspect, span * 0.58 + 3.4) * 1.08, fov: ISO_FOV };
  }

  /** Piste du renard : vers le but choisi, sinon vers la trouvaille la plus proche. */
  private sniff(): void {
    // En vol, cette touche fait descendre.
    if (this.paused || this.flying || this.scent.length > 0 || this.nose) return;
    this.audio.play('sniff');
    this.deeds.sniffed++;
    const { x, z } = this.player;
    if (this.room) {
      this.zone.spots.forEach((spot, i) => { if (spot.marker !== undefined) this.scent.push({ x: spot.x, y: 0.5, z: spot.z, at: this.time + i * 0.06, color: 0xffc531 }); });
      return;
    }
    const goal = (this.target && this.locate(this.target)) ?? this.town.nearestFind(x, z);
    if (goal) this.nose = { from: { x, z }, goal: this.town.leg({ x, z }, { x: goal.x, z: goal.z }, 'nose') };
  }

  /** Le flair cherche son chemin sur plusieurs images, puis la piste s'allume. */
  private smell(): void {
    if (!this.nose || this.room) return;
    const path = this.town.route(this.nose.from, this.nose.goal, THINK, 'nose');
    if (path === undefined) return;
    this.nose = null;
    if (!path) return;
    const { y } = this.player;
    pace(path, SCENT_STEP, 20).forEach((p, i) => {
      this.scent.push({ x: p.x, y: Math.max(this.town.ground(p.x, p.z), WATER_LEVEL, y - 1) + 0.55, z: p.z, at: this.time + 0.35 + i * 0.05, color: this.target ? 0xff9a3d : 0xb28dff });
    });
  }

  get hourOfDay(): number {
    return this.hour;
  }

  /** Règle l'heure, tant que le temps de la ville n'est pas fixé par les réglages. */
  setHour(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
  }

  cheat({ noclip = this.noclip, haste = this.haste }: { noclip?: boolean; haste?: number }): void {
    // On retombe sur ses pattes, hors des murs où l'on se trouvait.
    if (this.noclip && !noclip) this.settle();
    if (noclip) this.setFlying(false);
    this.noclip = noclip;
    this.haste = haste;
  }

  /** La ville est bâtie et le jeu tourne. */
  get ready(): boolean {
    return this.frame !== 0;
  }

  /** Nom de la carte graphique, pour un rapport de bug. */
  get graphics(): string {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  }

  get collidersShown(): boolean {
    return this.boxes.object.visible;
  }

  showColliders(on: boolean): void {
    this.boxes.object.visible = on;
  }

  /** Tire des fusées à côté du renard ; faux dans une pièce. */
  fireworks(count = 14): boolean {
    if (this.room) return false;
    this.audio.unlock();
    const { x, y, z } = this.player;
    // Loin devant la caméra, qui lève les yeux ; en vue isométrique, juste à côté.
    const [yaw, away] = this.mode === 'iso' ? [this.isoYaw, 3] : [this.yaw, 20];
    this.effects.fireworks(x - Math.sin(yaw) * away, y, z - Math.cos(yaw) * away, count, count > 3 ? 14 : 3);
    this.gazeUntil = this.time + 2.6 + (count - 1) * 0.55;
    return true;
  }

  /** Fait apparaître une voiture ou un vélo devant le renard, pour la console. */
  summon(what: 'car' | 'camaro' | 'bike' | 'rare'): boolean {
    if (this.room || this.ride) return false;
    const { x, z } = this.player;
    const [ux, uz] = [Math.sin(this.heading), Math.cos(this.heading)];
    const kind = what === 'camaro' ? CAMARO : what === 'bike' ? BIKES[Math.floor(Math.random() * BIKES.length)] : what === 'rare' ? RARES[1 + (this.shownRare++ % (RARES.length - 1))] : Math.floor(Math.random() * CAMARO);
    const away = what === 'bike' ? 2.6 : 4.5;
    this.town.park({ x: x + ux * away, z: z + uz * away, yaw: this.heading + Math.PI / 2, kind }, true);
    this.effects.puff(x + ux * away, 0.5, z + uz * away, 0xffffff, 20);
    return true;
  }

  /** Vitesse au volant, en m/s ; 0 à pied. */
  get speed(): number {
    return this.ride?.speed ?? 0;
  }

  get turbo(): Turbo | null {
    return this.ride?.turbo ?? null;
  }

  get open(): boolean {
    return this.city.open;
  }

  stats(): Stats {
    const { render, memory, programs } = this.renderer.info;
    const { x, y, z } = this.player;
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      ...this.clock.read(), calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0,
      pixels: this.renderer.getPixelRatio(), buildings: this.companies.length, obstacles: this.zone.colliders.size, position: { x, y, z }, hour: this.hour, memory: heap ? heap.usedJSHeapSize / 1_048_576 : null,
    };
  }

  get inside(): boolean {
    return this.room !== null;
  }

  get goal(): Point | null {
    return this.target && this.locate(this.target);
  }

  get finds(): readonly Find[] {
    return this.town.finds;
  }

  /** Position dehors, même quand on est dans une pièce. */
  get outside(): { x: number; z: number; yaw: number } {
    return this.place && this.door ? this.door : { x: this.player.x, z: this.player.z, yaw: this.heading };
  }

  private doorOf(place: Place): { x: number; z: number; yaw: number } | null {
    const site = 'service' in place ? (this.layout.lab?.services ?? SERVICE_SITES).find((s) => s.id === place.service) : this.town.lotOf(place.company);
    return site ? { ...doorstep(site.x, site.z, site.yaw, 3), yaw: site.yaw } : null;
  }

  locate(target: Target): { x: number; z: number } | null {
    if (!('spot' in target)) return this.doorOf(target);
    // Le bus de l'île d'en face s'arrête au bout du pont.
    return target.spot === 'port' ? PORT_STOP : target.spot === 'market' ? MARKET_STOP : { x: this.layout.far.gate.x - 4, z: this.layout.bridge.z + 5 };
  }

  guide(target: Target | null): void {
    if (JSON.stringify(target) === JSON.stringify(this.target)) return;
    this.target = target;
    this.arrived = false;
    this.lineStale = true;
    this.seek = null;
    this.legEnd = null;
    this.line.clear();
  }

  /** À pied ou en voiture, le trajet n'est pas le même : il se retrace. */
  private reroute(): void {
    this.lineStale = true;
    this.seek = null;
    this.legEnd = null;
  }

  highlight(id: string | null): void {
    this.room?.highlight(id);
  }

  /** But de la traînée dans le lieu où l'on est : la porte, ou la sortie si c'est ailleurs. */
  private nextStop(): Point | null {
    const { target, room, place } = this;
    if (!target) return null;
    if (!room) {
      const goal = this.locate(target);
      return goal && this.ride ? this.town.kerb(goal) : goal;
    }
    const here = !('spot' in target) && JSON.stringify(target) === JSON.stringify(place);
    return here ? null : room.entrance;
  }

  private lead(): void {
    const { line, player } = this;
    const goal = this.nextStop();
    const near = goal !== null && Math.hypot(goal.x - player.x, goal.z - player.z) < (this.room ? 1.6 : this.ride ? 7 : 3.4);
    if (goal && near && !this.room && !this.arrived) {
      this.arrived = true;
      this.events.onArrive();
    }
    if (!goal || near) {
      line.clear();
      this.lineStale = true;
      return;
    }
    if (!this.lineStale && !line.follow(player, this.ride ? 9 : 4)) {
      this.lineStale = true;
      this.seek = null;
    }
    // Un long trajet se cherche par étapes : la suivante s'ajoute avant que le renard n'arrive au bout.
    const more = !this.lineStale && this.legEnd !== null && line.end !== null && line.length < PROLONG;
    if ((this.lineStale || more) && (this.grounded || this.flying || line.empty) && this.time - this.laidAt > 0.4) this.lay(goal, more);
    line.update(this.time, player);
  }

  /** La recherche s'étale sur plusieurs images ; l'ancienne traînée reste en attendant. */
  private lay(goal: Point, extend: boolean): void {
    const { line, player, zone } = this;
    const use = this.ride ? 'drive' : 'line';
    if (!this.seek) {
      const from = extend ? line.end! : { x: player.x, z: player.z };
      this.seek = { from, to: zone.leg(from, goal, use), extend };
    }
    const { from, to } = this.seek;
    let path = zone.route(from, to, THINK, use);
    if (path === undefined) return;
    // Le renard a bougé entre-temps : le reste du trajet est déjà connu.
    if (!extend) path = zone.route(player, to, THINK, use) ?? path;
    this.seek = null;
    this.lineStale = false;
    this.laidAt = this.time;
    this.legEnd = Math.hypot(to.x - goal.x, to.z - goal.z) < 1 ? null : to;
    if (path) line.lay(path, (x, z) => (this.room ? 0 : Math.max(this.town.ground(x, z), WATER_LEVEL)), extend);
    else if (!extend) line.clear();
  }

  travel(target: { x: number; z: number; yaw?: number }): void {
    this.fade(() => {
      this.endTrip();
      this.hopOff(false);
      this.setFlying(false);
      this.closeRoom();
      this.player.set(target.x, 1, target.z);
      this.heading = target.yaw ?? this.heading;
      this.yaw = this.heading + Math.PI;
      this.focus.copy(this.player);
      this.trail.length = 0;
      this.lineStale = true;
    }, () => {
      // À l'arrivée, le quartier est peut-être encore à bâtir : le rideau attend.
      const near = this.town.sectors.ready(this.player, ARRIVAL);
      if (!near) this.town.sectors.stream(this.player, 40);
      return near;
    }, () => {
      this.settle();
      this.effects.puff(this.player.x, this.player.y, this.player.z, 0xffffff, 12);
    });
  }

  celebrate(kind: 'applied' | 'accepted' | 'small'): void {
    const { x, y, z } = this.player;
    this.audio.play('success');
    this.effects.confetti(x, y + 1.2, z, kind === 'small' ? 40 : 130);
    if (kind === 'accepted') this.fireworks(24);
  }

  /** Rideau : `run` change le décor, `ready` dit quand le relever, `settle` pose le renard. */
  private fade(run: () => void, ready: () => boolean = () => true, settle: () => void = () => undefined): void {
    if (this.transition) return;
    this.veil.classList.add('is-closed');
    this.transition = { at: performance.now() + 260, run, ready, settle };
  }

  private enter(place: Place): void {
    this.audio.play('open');
    this.door = this.doorOf(place);
    this.fade(() => {
      this.openRoom(place);
      if (!this.room) return;
      const { x, z } = this.room.entrance;
      this.player.set(x, 0, z);
      this.heading = Math.PI;
      this.roomYaw = 0;
      this.roomPitch = ROOM_PITCH;
      this.roomZoom = 1;
      this.velocity.set(0, 0, 0);
      this.events.onPlace(place);
    });
  }

  private openRoom(place: Place): void {
    const company = 'company' in place ? this.companies.find((c) => c.key === place.company) : undefined;
    if ('company' in place && !company) return;
    const { door } = this;
    this.setFlying(false);
    this.closeRoom();
    this.door = door ?? this.doorOf(place);
    this.roomKit = new Kit();
    this.room = new Room(this.roomKit, 'service' in place ? place : { company: company! }, this.data);
    this.place = place;
    this.audio.enter('service' in place ? place.service : null);
    this.zone = this.room;
    this.scene.add(this.room.root);
    this.town.root.visible = this.sky.root.visible = this.water.mesh.visible = false;
    this.scene.fog = null;
    this.scene.background = new Color(0x1d2433);
    this.effects.clear();
    this.setSpot(null);
    this.line.clear();
    this.lineStale = true;
    this.seek = null;
    this.legEnd = null;
  }

  private closeRoom(): void {
    if (!this.room) return;
    this.scene.remove(this.room.root);
    this.room.dispose();
    this.roomKit?.dispose();
    this.room = null;
    this.roomKit = null;
    this.place = null;
    this.audio.enter(null);
    this.door = null;
    this.nose = null;
    this.seek = null;
    this.legEnd = null;
    this.zone = this.town;
    this.town.root.visible = this.sky.root.visible = this.water.mesh.visible = true;
    this.scene.background = null;
    this.sky.attach(this.scene);
    this.effects.clear();
    this.setSpot(null);
    this.line.clear();
    this.lineStale = true;
    this.events.onPlace(null);
  }

  leave(): void {
    if (!this.place) return;
    const { door } = this;
    this.audio.play('close');
    this.fade(() => {
      this.closeRoom();
      this.player.set(door?.x ?? 0, 0, door?.z ?? 13);
      this.heading = door?.yaw ?? 0;
      this.yaw = this.heading + Math.PI;
      this.settle();
      this.trail.length = 0;
    });
  }

  goHome(): void {
    this.endTrip();
    this.hopOff(false);
    this.setFlying(false);
    this.closeRoom();
    this.player.set(0, 0, 13);
    this.heading = Math.PI;
  }

  sleep(): void {
    this.fade(() => {
      this.hour = this.hour >= 7 && this.hour < 20 ? 21.5 : 8;
    });
  }

  private adopt(): void {
    const duck = new Actor(this.kit, DUCKLING, 'duckling', this.followers.length * 1.1);
    duck.root.position.copy(this.player);
    this.followers.push(duck);
    this.scene.add(duck.root);
  }

  private command(command: Command): void {
    this.audio.unlock();
    if (this.travelling) {
      // Pressé : un appui passe la fin de l'animation.
      if (command === 'interact' || command === 'jump' || command === 'menu') this.hurry();
      return;
    }
    if (command === 'interact') this.interact();
    else if (command === 'jump') this.jump();
    else if (command === 'sniff') this.sniff();
    else if (command === 'turn') this.turn();
    else this.events.onCommand(command);
  }

  private turn(): void {
    if (this.paused) return;
    if (this.mode === 'iso') this.corner = nearestCorner(this.corner + Math.PI / 2);
    else if (this.room) this.roomYaw = Math.round((this.roomYaw + Math.PI / 2) / (Math.PI / 2)) * (Math.PI / 2);
    else this.yaw = this.heading + Math.PI;
  }

  private jump(): void {
    if (this.paused || this.noclip || this.ride) return;
    const twice = this.time - this.tappedAt < DOUBLE_TAP;
    this.tappedAt = twice ? -Infinity : this.time;
    // Deux appuis rapprochés, et l'hélice démarre : un simple saut ne fait jamais décoller.
    if (twice && this.blades && !this.flying && !this.room && !this.swimming && !this.grounded) {
      this.velocity.y = Math.max(this.velocity.y, 3);
      this.setFlying(true);
      return;
    }
    if (!this.grounded && !this.swimming) return;
    this.deeds.jumped++;
    this.velocity.y = this.swimming ? JUMP * 0.9 : JUMP;
    this.grounded = false;
    this.audio.play('jump');
  }

  /** Dans le bus, ou en train d'y monter ou d'en descendre. */
  private get travelling(): boolean {
    return this.trip !== null && !this.trip.over;
  }

  /** Prend le bus à l'arrêt le plus proche, jusqu'à celui-ci. */
  takeBus(to: StopId): void {
    const { player, town } = this;
    const away = (stop: BusStop) => Math.hypot(stop.x - player.x, stop.z - player.z);
    const [from] = [...town.stops].sort((a, b) => away(a) - away(b));
    const target = town.stops.find((stop) => stop.id === to);
    if (!target || this.room || this.transition || this.travelling) return;
    if (this.calm.matches || away(from) > 8) {
      this.travel({ ...waitingAt(target), yaw: target.yaw });
      return;
    }
    this.hopOff(false);
    this.setFlying(false);
    this.endTrip();
    const bus = this.kit.object(BUS, { voxel: 0.125 }, 'bus');
    this.scene.add(bus);
    this.trip = { from, to: target, leg: 'leave', time: 0, bus, start: { x: player.x, z: player.z }, aboard: false, over: false };
    this.walkTo = null;
    this.velocity.set(0, 0, 0);
    this.setSpot(null);
    this.film(from);
    this.rideBus(0);
  }

  /** Cadre l'arrêt depuis le trottoir, un peu en avant : on voit venir le bus, et qui y monte. */
  private film(stop: BusStop | null): void {
    this.origin = this.shot;
    this.glide = 0;
    if (!stop) {
      this.cinema = null;
      return;
    }
    const [middle, heading] = [doorstep(stop.x, stop.z, stop.yaw, stop.lane * 0.55), headingAt(stop)];
    const y = this.town.ground(stop.x, stop.z) + 1.3;
    if (this.mode === 'iso') this.cinema = { ...middle, y, yaw: this.isoYaw, pitch: ISO_PITCH, height: 17, fov: ISO_FOV };
    else this.cinema = { ...middle, y, yaw: Math.atan2(Math.sin(heading) - Math.sin(stop.yaw) * 0.42, Math.cos(heading) - Math.cos(stop.yaw) * 0.42), pitch: 0.17, height: this.aspect < 1 ? 11 : 7.6, fov: FOV };
  }

  private hurry(): void {
    const { trip } = this;
    if (!trip || this.transition) return;
    if (trip.leg === 'leave') this.cross(trip);
    else trip.time = Math.max(trip.time, ARRIVING.come + ARRIVING.wait);
  }

  /** Le rideau tombe, et se relève à l'autre arrêt. */
  private cross(trip: Trip): void {
    const { to } = trip;
    this.fade(() => {
      trip.leg = 'arrive';
      trip.time = 0;
      trip.aboard = true;
      const door = doorAt(to);
      this.player.set(door.x, this.town.ground(door.x, door.z), door.z);
      this.focus.copy(this.player);
      this.lineStale = true;
      this.film(to);
      this.glide = 1;
      this.rideBus(0);
    }, () => {
      const near = this.town.sectors.ready(this.player, ARRIVAL);
      if (!near) this.town.sectors.stream(this.player, 40);
      return near;
    });
  }

  private endTrip(): void {
    if (!this.trip) return;
    this.scene.remove(this.trip.bus);
    this.trip = null;
    this.cinema = null;
    this.audio.engine(null);
  }

  /** Une image du trajet : la place du bus, et celle du renard qui y monte ou en descend. */
  private rideBus(dt: number): void {
    const { trip, player } = this;
    if (!trip) return;
    // Derrière le rideau, le bus attend que la ville soit prête.
    if (!(trip.leg === 'arrive' && this.transition)) trip.time += dt;
    const leaving = trip.leg === 'leave';
    const [stop, timing] = leaving ? [trip.from, LEAVING] : [trip.to, ARRIVING];
    const along = busAlong(trip.time, timing);
    const at = laneAt(stop, along);
    const pace = dt > 0 ? Math.hypot(at.x - trip.bus.position.x, at.z - trip.bus.position.z) / dt : 0;
    trip.bus.position.set(at.x, this.town.ground(at.x, at.z), at.z);
    trip.bus.rotation.y = headingAt(stop);
    this.audio.engine(Math.min(1, pace / 34), false);
    const { come, wait, go } = timing;
    if (trip.over) {
      if (trip.time > come + wait + go) this.endTrip();
      return;
    }
    const step = MathUtils.clamp((trip.time - come - 0.1) / (wait - 0.35), 0, 1);
    const door = doorAt(stop);
    const [a, b] = leaving ? [trip.start, door] : [door, waitingAt(stop)];
    const before = { x: player.x, z: player.z };
    player.x = MathUtils.lerp(a.x, b.x, step);
    player.z = MathUtils.lerp(a.z, b.z, step);
    player.y += (this.town.ground(player.x, player.z) - player.y) * Math.min(1, dt * 16 || 1);
    const walking = step > 0 && step < 1;
    // Descendu, il se tourne le long du trottoir : la caméra ne finit pas derrière l'abri.
    const wanted = walking ? Math.atan2(b.x - a.x, b.z - a.z) : leaving ? stop.yaw : headingAt(stop);
    this.heading += turnBetween(this.heading, wanted) * Math.min(1, dt * 9);
    this.pace = walking && dt > 0 ? Math.min(WALK, Math.hypot(player.x - before.x, player.z - before.z) / dt) : 0;
    this.grounded = true;
    this.swimming = false;
    // Il disparaît sur la marche, avant de traverser la carrosserie.
    const aboard = leaving ? step > 0.8 : step < 0.2;
    if (aboard !== trip.aboard) {
      trip.aboard = aboard;
      this.audio.play('door');
      if (!aboard) this.trail.length = 0;
      this.followers.forEach((duck) => {
        duck.root.visible = !aboard;
        if (!aboard) duck.root.position.copy(player);
      });
    }
    if (leaving) {
      if (trip.time > come + wait + go * 0.6 && !this.transition) this.cross(trip);
    } else if (trip.time >= come + wait) {
      trip.over = true;
      this.heading = headingAt(stop);
      this.yaw = this.heading + Math.PI;
      this.lineStale = true;
      this.film(null);
    }
  }

  private hopIn(id: string): void {
    const parked = this.town.unpark(id);
    if (!parked) return;
    const { kind, x, z, yaw } = parked;
    const { body, wheel, voxel, axle, seat, bike, top } = CARS[kind];
    const root = new Group();
    root.rotation.order = 'YXZ';
    root.add(this.kit.object(body, { voxel }, `body:${kind}`));
    const wheels = [axle.front, axle.rear].flatMap((ahead) => (bike ? [0] : [-1, 1]).map((side) => {
      const [hub, tire] = [new Group(), this.kit.object(wheel, { voxel }, `wheel:${kind}`)];
      hub.position.set(side * axle.x, axle.radius, ahead);
      hub.add(tire);
      root.add(hub);
      return { hub, tire, front: ahead > 0 };
    }));
    this.setFlying(false);
    this.scene.add(root);
    this.ride = { kind, root, wheels, top, turbo: bike ? null : FULL, speed: 0, steer: 0, spin: 0, pitch: 0, roll: 0 };
    this.player.set(x, this.town.ground(x, z), z);
    this.heading = yaw;
    this.pace = 0;
    this.velocity.set(0, 0, 0);
    this.walkTo = null;
    this.setSpot(null);
    this.root.position.set(0, seat.y, seat.z);
    root.add(this.root);
    // En voiture, les canetons montent à l'arrière ; à vélo, ils suivent en volant.
    this.followers.forEach((duck) => { duck.root.visible = bike === true; });
    this.audio.play(bike ? 'bell' : 'door');
    this.chain = 0;
    this.reroute();
    this.events.onRide(bike ? 'bike' : 'car');
  }

  /** Descend, et laisse le véhicule garé là ; `keep` faux : il est déjà rangé ailleurs. */
  private hopOff(aloud = true, keep = true): void {
    const { ride, player, heading } = this;
    if (!ride) return;
    this.ride = null;
    const { x, z } = player;
    const { width, length, bike } = CARS[ride.kind];
    this.scene.remove(ride.root);
    this.scene.add(this.root);
    if (keep) this.town.park({ x, z, yaw: heading, kind: ride.kind }, true);
    this.audio.engine(null);
    this.reroute();
    if (aloud) this.audio.play(bike ? 'step' : 'door');
    this.events.onRide(null);
    if (!bike) {
      this.followers.forEach((duck) => {
        duck.root.visible = true;
        duck.root.position.copy(player);
      });
      this.trail.length = 0;
    }
    // À gauche si la place est libre, sinon à droite, sinon derrière.
    const aside = width / 2 + 0.95;
    const places = [[aside, 0], [-aside, 0], [0, -length / 2 - 1.1], [0, length / 2 + 1.1]].map(([right, ahead]) => ({ x: x + right * Math.cos(heading) + ahead * Math.sin(heading), z: z - right * Math.sin(heading) + ahead * Math.cos(heading) }));
    const free = places.find((p) => this.town.colliders.free(p.x, this.town.ground(p.x, p.z), p.z, 0.45) && this.town.ground(p.x, p.z) > WATER_LEVEL) ?? places[0];
    player.x = free.x;
    player.z = free.z;
    this.settle();
  }

  /** Range le véhicule que l'on conduit, sort celui qui dort au garage, ou échange les deux. */
  private useGarage(): void {
    const { ride, garage } = this;
    if (!ride && garage === null) return;
    this.audio.play('open');
    this.fade(() => {
      this.hopOff(false, false);
      this.garage = ride?.kind ?? null;
      this.town.setGarage(this.garage);
      this.events.onGarage(this.garage);
      this.player.set(GARAGE_STOP.x, 0, GARAGE_STOP.z + 0.6);
      this.heading = Math.PI;
      this.yaw = 0;
      if (garage !== null) {
        // Dans la rue, prêt à partir : devant la porte, la caméra se retrouverait dans le garage.
        this.hopIn(this.town.park({ ...GARAGE_EXIT, kind: garage }, true));
        this.yaw = this.heading + Math.PI;
      } else this.settle();
      this.focus.copy(this.player);
    });
  }

  private get root(): Group {
    return this.actor.root;
  }

  interact(): void {
    const { spot } = this;
    if (this.ride && !this.paused && !this.transition) {
      if (spot?.action.type === 'garage') this.useGarage();
      else this.hopOff();
      return;
    }
    if (this.paused || !spot || this.transition) return;
    const { action } = spot;
    this.walkTo = null;
    switch (action.type) {
      case 'enter': this.enter(action.place); break;
      case 'leave': this.leave(); break;
      case 'duckling':
        if (this.town.takeDuckling(action.index)) {
          this.foundDucklings = [...this.foundDucklings, action.index];
          this.adopt();
          this.audio.play('quack');
          this.setSpot(null);
          this.events.onDuckling(action.index);
        }
        break;
      case 'drive': this.hopIn(action.car); break;
      case 'garage':
        if (action.stored) this.useGarage();
        else this.events.onAction(action, spot.id);
        break;
      case 'sleep': this.sleep(); this.events.onAction(action, spot.id); break;
      case 'plot': this.audio.play('paper'); this.events.onAction(action, spot.id); break;
      default: this.events.onAction(action, spot.id);
    }
  }

  /** Clic sur le sol : le renard y va. */
  private tap(clientX: number, clientY: number): void {
    this.audio.unlock();
    this.renderer.domElement.focus({ preventScroll: true });
    if (this.paused) return;
    const rect = this.container.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), this.camera);
    const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -Math.max(this.player.y, WATER_LEVEL)), new Vector3());
    if (!hit || hit.distanceTo(this.player) > 70 || this.view || this.ride) return;
    const { spot } = this;
    if (spot && Math.hypot(spot.x - hit.x, spot.z - hit.z) < 1.8) {
      this.interact();
      return;
    }
    this.walkTo = { x: hit.x, z: hit.z, stuck: 0 };
    this.effects.puff(hit.x, Math.max(hit.y, this.player.y), hit.z, 0xffc531, 5);
  }

  private setSpot(spot: Spot | null): void {
    if (spot === this.spot) return;
    this.spot = spot;
    this.events.onPrompt(spot?.action ?? null);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.stage();
    if (this.view?.kind === 'page') {
      this.wall = this.surface;
      this.shelving = this.booked;
    }
  }

  private readonly loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const { transition } = this;
    if (transition && now >= transition.at) {
      transition.run?.();
      transition.run = null;
      if (transition.ready()) {
        this.transition = null;
        transition.settle();
        this.veil.classList.remove('is-closed');
      }
    }
    // Une page est ouverte : 30 images par seconde suffisent au décor.
    if (this.shown === 1 && !this.transition && now - this.drawn < 30) return;
    if (this.drawn > 0) this.clock.add(now - this.drawn);
    this.drawn = now;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    if (this.shelving) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.notebook.scene, this.notebook.camera);
      this.renderer.autoClear = true;
    }
    this.adapt(now);
  };

  /** Ordinateur trop lent : moins de pixels plutôt que des saccades. */
  private adapt(now: number): void {
    const { frames } = this;
    frames.count++;
    if (this.shown > 0) {
      frames.since = now;
      frames.count = 0;
      return;
    }
    if (now - frames.since < 3000) return;
    const fps = (frames.count * 1000) / (now - frames.since);
    if (frames.since > 0 && fps < 38 && frames.ratio > 0.55 && !document.hidden) {
      frames.ratio *= 0.8;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * frames.ratio);
      this.resize();
    }
    frames.since = now;
    frames.count = 0;
  }

  private update(dt: number): void {
    this.time += dt;
    this.kit.time.value = this.time;
    if (this.roomKit) this.roomKit.time.value = this.time;
    this.tick(dt);
    if (this.trip) this.rideBus(dt);
    // La manette ne se lit qu'en la demandant.
    if (this.travelling) this.input.read();
    if (!this.transition && !this.travelling) this.move(dt);
    if (this.room) this.room.update(dt, this.time, this.player);
    else this.town.update(dt, this.time, this.player, this.ride?.speed ?? 0);
    this.placeActors(dt);
    this.readStreet();
    this.findSpot();
    this.look(dt);
    this.lead();
    this.smell();
    this.emitScent();
    this.boxes.update(this.time, this.zone.colliders, this.player.x, this.player.z);
    this.expand();
    if (!this.room) {
      this.town.hour = this.hour;
      this.sky.update(dt, this.hour, this.player);
      this.water.update(this.time, this.sky, this.player);
    }
    this.effects.update(dt);
  }

  /** Dit le nom de la rue quand on en change ; entre deux rues, le dernier reste affiché un instant. */
  private readStreet(): void {
    if (this.room || (this.time - this.streetAt < 0.4 && this.time >= this.streetAt)) return;
    this.streetAt = this.time;
    const street = this.town.streetAt(this.player.x, this.player.z);
    if (street === this.street) return;
    this.street = street;
    this.events.onStreet(street);
  }

  get streets(): Town['named'] {
    return this.town.named;
  }

  private tick(dt: number): void {
    const fixed = FIXED_HOURS[this.timeMode];
    if (this.timeMode === 'real') {
      const now = new Date();
      this.hour = now.getHours() + now.getMinutes() / 60;
    } else if (fixed !== undefined) this.hour += (fixed - this.hour) * Math.min(1, dt * 2);
    else this.hour = (this.hour + (dt * 24) / DAY_LENGTH) % 24;
  }

  /** Pente du sol dans cette direction : positive si l'on monte. */
  private gradeAt({ x, z }: Point, heading: number): number {
    const [ux, uz] = [Math.sin(heading) * 2, Math.cos(heading) * 2];
    return (this.terrain.relief(x + ux, z + uz) - this.terrain.relief(x - ux, z - uz)) / 4;
  }

  /** Au volant : gaz, frein, volant, et des murs qui arrêtent. */
  private steer(dt: number, ride: Ride): void {
    const { x: turn, y: gas } = this.input.read();
    const car = CARS[ride.kind];
    const p = this.player;
    if (car.bike) ride.top += (bikeTop(this.gradeAt(p, this.heading)) - ride.top) * Math.min(1, dt * 1.6);
    if (ride.turbo) {
      const before = ride.turbo.on;
      ride.turbo = turbo(ride.turbo, gas > 0 && this.input.boosting, dt);
      if (ride.turbo.on && !before) this.audio.play('turbo');
      // La pointe monte vite, et retombe en douceur une fois la réserve vide.
      const goal = car.top * (ride.turbo.on ? SURGE.top : 1);
      ride.top += (goal - ride.top) * Math.min(1, dt * (goal > ride.top ? 4 : 0.9));
    }
    const boosted = ride.turbo?.on ? car.push * SURGE.push : car.push;
    const next = drive({ heading: this.heading, speed: ride.speed, steer: ride.steer }, { gas, turn }, { ...car, top: ride.top, push: boosted }, dt);
    const [ux, uz] = [Math.sin(next.heading), Math.cos(next.heading)];
    const to = { x: p.x + ux * next.speed * dt, z: p.z + uz * next.speed * dt };
    const body = carBody(car);
    const crushed = this.noclip ? 0 : body.reduce((sum, { ahead, radius }) => sum + this.town.trample(to.x + ux * ahead, p.y, to.z + uz * ahead, radius + 0.1), 0);
    if (crushed > 0) this.audio.play('rustle');
    const pushed = this.noclip ? to : this.town.colliders.advance(p, p.y, to, next.heading, body);
    const ahead = Math.sign(next.speed || 1) * car.length * 0.5;
    const [ground, edge] = [this.town.ground(pushed.x, pushed.z), this.town.ground(pushed.x + ux * ahead, pushed.z + uz * ahead)];
    // Ni dans l'eau, ni contre une falaise.
    const stopped = !this.noclip && (Math.min(ground, edge) < WATER_LEVEL + 0.2 || Math.max(ground, edge) - Math.max(p.y, this.town.ground(p.x, p.z)) > 1.1);
    // Un buisson freine à peine.
    let speed = next.speed * 0.95 ** crushed;
    if (stopped) speed *= -0.25;
    else {
      const done = (pushed.x - p.x) * ux + (pushed.z - p.z) * uz;
      const wanted = next.speed * dt;
      // Un mur de face arrête net ; un frottement ralentit seulement.
      if (Math.abs(wanted) > 1e-4) {
        const kept = MathUtils.clamp(done / wanted, 0, 1);
        if (kept < 0.55 && Math.abs(speed) > 4) this.audio.play('thud');
        speed *= kept < 0.97 ? kept * 0.96 : 1;
      }
      p.x = pushed.x;
      p.z = pushed.z;
      this.heading = next.heading;
    }
    p.y += (Math.max(ground, this.town.colliders.floor(p.x, p.y, p.z, 0.6)) - p.y) * Math.min(1, dt * (11 + Math.abs(speed)));
    const [front, back] = [1, -1].map((s) => this.town.ground(p.x + ux * s * car.axle.front, p.z + uz * s * car.axle.front));
    ride.pitch += (Math.atan2(back - front, car.axle.front * 2) - ride.pitch) * Math.min(1, dt * 7);
    const [left, right] = [1, -1].map((s) => this.town.ground(p.x + uz * s * car.axle.x, p.z - ux * s * car.axle.x));
    ride.roll += (Math.atan2(left - right, car.axle.x * 2) - ride.roll) * Math.min(1, dt * 7);
    ride.speed = speed;
    ride.steer = next.steer;
    ride.spin += (speed / car.axle.radius) * dt;
    this.pace = 0;
    this.swimming = false;
    this.grounded = true;
    this.velocity.set(0, 0, 0);
    if (car.bike) {
      this.chain += Math.abs(speed) * dt;
      if (this.chain > 1.1 && gas > 0) {
        this.chain = 0;
        this.audio.play('chain');
      }
      return;
    }
    // Démarrage en trombe, ou virage serré : un peu de fumée.
    if (car.muscle && ((gas > 0 && speed > 0.5 && speed < 9) || (Math.abs(turn) > 0.5 && speed > 15))) this.effects.puff(p.x - ux * 1.9, p.y, p.z - uz * 1.9, 0xe9e6df, 2);
    if (ride.turbo?.on) for (const s of [-0.45, 0.45]) this.effects.puff(p.x - ux * car.length * 0.52 + uz * s, p.y + 0.15, p.z - uz * car.length * 0.52 - ux * s, Math.random() < 0.5 ? 0xffb347 : 0x7fd0ff, 1);
    this.audio.engine(Math.min(1, Math.abs(speed) / car.top), car.muscle);
  }

  private placeRide({ root, wheels, steer, spin, pitch, roll, speed, kind }: Ride): void {
    const { x, y, z } = this.player;
    root.position.set(x, y, z);
    // La caisse penche dans les virages et se cabre à l'accélération ; un vélo, lui, se couche vers l'intérieur.
    const { seat, bike } = CARS[kind];
    root.rotation.set(pitch, this.heading, roll + (bike ? MathUtils.clamp(-steer * speed * 0.16, -0.42, 0.42) : MathUtils.clamp(steer * speed * 0.006, -0.05, 0.05)));
    for (const { hub, tire, front } of wheels) {
      if (front) hub.rotation.y = -steer;
      tire.rotation.x = spin;
    }
    this.root.position.set(0, seat.y, seat.z);
    this.root.rotation.y = 0;
  }

  private move(dt: number): void {
    if (this.ride) {
      this.steer(dt, this.ride);
      this.harvest();
      return;
    }
    const { x: right, y: forward, run } = this.input.read();
    const p = this.player;
    let dx = 0;
    let dz = 0;
    let fast = run;
    if (right !== 0 || forward !== 0) {
      this.walkTo = null;
      const view = this.mode === 'iso' || this.room ? this.shot.yaw : this.yaw;
      dx = right * Math.cos(view) - forward * Math.sin(view);
      dz = -right * Math.sin(view) - forward * Math.cos(view);
    } else if (this.walkTo) {
      const ox = this.walkTo.x - p.x;
      const oz = this.walkTo.z - p.z;
      const left = Math.hypot(ox, oz);
      if (left < 0.35 || this.walkTo.stuck > 0.5) this.walkTo = null;
      else {
        dx = ox / left;
        dz = oz / left;
        fast = left > 12;
      }
    }
    const amount = Math.hypot(dx, dz);
    const top = (this.flying ? (fast ? DASH : FLOAT) : this.swimming ? SWIM : fast ? RUN * (this.boots ? BOOTS : 1) : WALK) * this.haste * (this.noclip && fast ? 2 : 1);
    this.pace += (amount * top - this.pace) * Math.min(1, dt * 11);
    if (amount > 0.05) this.heading += turnBetween(this.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 12);

    const before = { x: p.x, z: p.z };
    if (this.view?.kind === 'talk') this.faceSpeaker(dt, this.view.spot);
    if (this.pace > 0.05 || this.view?.kind === 'talk') {
      const [ux, uz] = amount > 0.05 ? [dx / amount, dz / amount] : [Math.sin(this.heading), Math.cos(this.heading)];
      const back = this.view?.kind === 'talk' ? this.stepBack(dt, this.view.spot) : { x: 0, z: 0 };
      const to = { x: p.x + ux * this.pace * dt + back.x, z: p.z + uz * this.pace * dt + back.z };
      const pushed = this.noclip ? to : this.zone.colliders.advance(before, p.y, to, this.heading);
      p.x = pushed.x;
      p.z = pushed.z;
      if (!this.room && !this.noclip) this.keepAshore(before);
      const advanced = Math.hypot(p.x - before.x, p.z - before.z);
      if (this.view === null) this.deeds.walked += advanced;
      if (fast && this.view === null) this.deeds.ran += advanced;
      if (this.walkTo && advanced < this.pace * dt * 0.35) this.walkTo.stuck += dt;
    }
    this.fall(dt);
    this.footsteps(dt);
    this.harvest();
  }

  private harvest(): void {
    if (this.room) return;
    const { x, y, z } = this.player;
    const index = this.town.takeGrapes(x, y, z);
    if (index === null) return;
    this.foundGrapes = [...this.foundGrapes, index];
    this.audio.play('pick');
    this.events.onGrapes(index);
  }

  private faceSpeaker(dt: number, id: string): void {
    const spot = this.zone.spots.find((s) => s.id === id);
    if (!spot) return;
    const { x, z } = spot.face ?? spot;
    this.heading += turnBetween(this.heading, Math.atan2(x - this.player.x, z - this.player.z)) * Math.min(1, dt * 7);
  }

  /** Trop près pour parler : on recule d'un pas. */
  private stepBack(dt: number, id: string): Point {
    const spot = this.zone.spots.find((s) => s.id === id);
    const { x, z } = spot?.face ?? spot ?? this.player;
    const [dx, dz] = [this.player.x - x, this.player.z - z];
    const distance = Math.hypot(dx, dz);
    if (distance >= TALK_DISTANCE || distance < 1e-3) return { x: 0, z: 0 };
    const step = ((TALK_DISTANCE - distance) / distance) * Math.min(1, dt * 8);
    return { x: dx * step, z: dz * step };
  }

  private keepAshore(before: { x: number; z: number }): void {
    const out = this.terrain.shore(this.player.x, this.player.z);
    const { x, z } = this.player;
    const { town, far, bridge } = this.layout;
    // Pont fermé : ni à la nage, ni en volant.
    if (!this.city.open && x < bridge.x && before.x >= bridge.x) {
      this.turnBack(before, 'bridge');
      return;
    }
    // Jetée et port avancent dans la mer, et un bras de mer sépare les deux îles : on peut y nager.
    const strait = x < town.west && x > far.town.east && Math.abs(z - bridge.z) < 70;
    const limit = this.flying ? ALOFT : strait || (x > -45 && x < 112 && z > 60) ? 54 : OFFSHORE;
    if (out < limit || out < this.terrain.shore(before.x, before.z)) return;
    this.turnBack(before, this.flying ? 'wind' : 'water');
  }

  private turnBack(before: Point, why: Limit): void {
    this.player.x = before.x;
    this.player.z = before.z;
    this.walkTo = null;
    if (this.time - this.warnedAt <= 6) return;
    this.warnedAt = this.time;
    this.events.onFar(why);
  }

  /** Sans collisions : la touche de saut monte, celle du flair descend. */
  private hover(dt: number): void {
    const climb = (this.input.holds('jump') ? 1 : 0) - (this.input.holds('sniff') ? 1 : 0);
    this.player.y = Math.max(-3, this.player.y + climb * 9 * this.haste * dt);
    this.velocity.set(0, 0, 0);
    this.swimming = false;
    this.grounded = true;
  }

  /** Sous l'hélice : la touche de saut fait monter, celle du flair redescendre. */
  private glideOn(dt: number): void {
    const p = this.player;
    const climb = (this.input.holds('jump') ? 1 : 0) - (this.input.holds('sniff') ? 1 : 0);
    const floor = Math.max(this.zone.height(p.x, p.z), this.zone.colliders.floor(p.x, p.y, p.z, RADIUS));
    const { y, speed, landed } = fly({ y: p.y, speed: this.velocity.y }, climb, floor, WATER_LEVEL - 0.42, dt);
    p.y = y;
    this.velocity.y = speed;
    this.grounded = this.swimming = false;
    this.audio.propeller(Math.min(1, (climb > 0 ? 0.7 : 0.2) + this.pace / (DASH * 2)));
    if (!landed) return;
    this.setFlying(false);
    if (y > WATER_LEVEL - 0.42) {
      this.grounded = true;
      this.audio.play('step');
      this.effects.puff(p.x, p.y, p.z, 0xe8dcc4, 8);
    }
  }

  private fall(dt: number): void {
    if (this.noclip) {
      this.hover(dt);
      return;
    }
    if (this.flying) {
      this.glideOn(dt);
      return;
    }
    const p = this.player;
    const floor = Math.max(this.zone.height(p.x, p.z), this.zone.colliders.floor(p.x, p.y, p.z, RADIUS));
    const surface = WATER_LEVEL - 0.42;
    const wet = !this.room && floor < surface;
    if (wet && p.y <= surface + 0.02 && this.velocity.y <= 0) {
      if (!this.swimming) {
        this.effects.splash(p.x, WATER_LEVEL, p.z);
        this.audio.play('splash');
      }
      this.swimming = true;
      this.grounded = false;
      this.velocity.y = 0;
      p.y += (surface - p.y) * Math.min(1, dt * 8);
      return;
    }
    if (this.swimming && !wet) this.grounded = true;
    this.swimming = false;
    if (this.grounded && p.y - floor < 0.55 && this.velocity.y <= 0) {
      // Suit le relief sans rebondir sur chaque marche.
      p.y += (floor - p.y) * Math.min(1, dt * 16);
      if (Math.abs(floor - p.y) < 0.01) p.y = floor;
      return;
    }
    this.velocity.y -= GRAVITY * dt;
    p.y += this.velocity.y * dt;
    if (p.y <= floor && this.velocity.y <= 0) {
      p.y = floor;
      this.velocity.y = 0;
      if (!this.grounded) this.effects.puff(p.x, p.y, p.z, 0xe8dcc4, 5);
      this.grounded = true;
    } else this.grounded = false;
  }

  private footsteps(dt: number): void {
    if (!this.grounded || this.pace < 1) return;
    this.stepIn -= dt * this.pace;
    if (this.stepIn > 0) return;
    this.stepIn = 1.7;
    this.audio.play('step');
    if (this.pace > WALK + 1 && !this.room) this.effects.puff(this.player.x, this.player.y, this.player.z);
  }

  private placeActors(dt: number): void {
    const { root } = this;
    if (this.ride) {
      this.placeRide(this.ride);
      const { bike } = CARS[this.ride.kind];
      // Assis au volant, il suit la route du regard ; à vélo, il pédale.
      this.actor.update(dt, this.time, bike ? { speed: Math.abs(this.ride.speed), cycling: true } : { speed: 0, driving: true });
      if (this.blades) this.blades.rotation.y += dt * (1.2 + Math.abs(this.ride.speed) * 0.7);
      if (bike) this.leadDucks(dt);
      return;
    }
    root.position.copy(this.player);
    root.rotation.y = this.heading;
    this.actor.update(dt, this.time, { speed: this.pace, swimming: this.swimming, airborne: !this.grounded && !this.swimming, flying: this.flying, attentive: this.view !== null });
    if (this.blades) this.blades.rotation.y += dt * (this.flying ? 24 : 1.2 + this.pace * 0.7);
    if (this.beside) this.stepAside(root, this.beside);
    this.leadDucks(dt);
  }

  /** Les canetons marchent dans les pas du renard ; s'il vole ou file à vélo, ils battent des ailes derrière lui. */
  private leadDucks(dt: number): void {
    if (this.followers.length === 0) return;
    const fast = this.ride !== null && Math.abs(this.ride.speed) > 4;
    const latest = this.trail[0];
    if (!latest || latest.distanceTo(this.player) > 0.25) this.trail.unshift(this.player.clone());
    this.trail.length = Math.min(this.trail.length, 60);
    this.followers.forEach((duck, i) => {
      const goal = this.trail[Math.min(this.trail.length - 1, 4 + i * 3)] ?? this.player;
      const at = duck.root.position;
      const gap = Math.hypot(goal.x - at.x, goal.z - at.z);
      if (gap > 25) at.copy(goal);
      const step = Math.min(gap, dt * Math.max(2, gap * 5));
      if (gap > 0.08) {
        at.x += ((goal.x - at.x) / gap) * step;
        at.z += ((goal.z - at.z) / gap) * step;
        duck.root.rotation.y += turnBetween(duck.root.rotation.y, Math.atan2(goal.x - at.x, goal.z - at.z)) * Math.min(1, dt * 10);
      }
      const surface = Math.max(this.zone.height(at.x, at.z), WATER_LEVEL - 0.08, Math.min(goal.y + 0.3, this.zone.colliders.floor(at.x, goal.y + 0.3, at.z, 0.2)));
      // Chacun à sa hauteur, un peu en désordre ; ensuite, ils se posent en douceur.
      const aloft = this.flying ? Math.max(surface, goal.y - 0.3 + Math.sin(this.time * 3 + i * 2) * 0.16) : fast ? surface + 0.9 + Math.sin(this.time * 4 + i * 2) * 0.14 : surface;
      at.y += (aloft - at.y) * Math.min(1, dt * (at.y - surface > 0.6 ? 4 : 12));
      duck.update(dt, this.time, { speed: gap > 0.15 ? 4 : 0, flying: at.y > surface + 0.3 });
    });
  }

  private findSpot(): void {
    const { x, y, z } = this.player;
    let best: Spot | null = null;
    let score = Infinity;
    for (const spot of this.zone.spots) {
      const distance = Math.hypot(spot.x - x, spot.z - z);
      if (distance > spot.radius || Math.abs((spot.y ?? 0) - y) > 2.5) continue;
      // À distance égale, une voiture puis une porte fermée passent après le reste.
      // Au volant, on ne s'arrête que devant le garage.
      if (this.ride && spot.action.type !== 'garage') continue;
      const value = distance / spot.radius + (spot.action.type === 'plot' ? 1 : spot.action.type === 'drive' ? 0.6 : 0);
      if (value < score) {
        best = spot;
        score = value;
      }
    }
    if (best?.action.type === 'garage') best = this.town.garageSpot(this.ride !== null);
    if (this.travelling) best = null;
    this.setSpot(this.paused || this.transition ? null : best);
    this.marker.visible = best?.marker !== undefined && !this.view && !this.ride;
    if (best?.marker !== undefined) {
      this.marker.position.set(best.x, (best.y ?? 0) + best.marker + Math.sin(this.time * 4) * 0.1, best.z);
      this.marker.rotation.y = this.shot.yaw;
    }
  }

  /** Écran ou dossier : lu de trop près pour que le renard tienne à côté. */
  private get tooClose(): boolean {
    return this.surface !== null && this.surface.width < WIDE && this.glide > 0.35;
  }

  /** Pendant une lecture sur un grand tableau, le renard s'assoit au bord, sans gêner la page. */
  private stepAside(root: Group, surface: Surface): void {
    if (!this.framed) return;
    const far = distanceOf(this.framed);
    const from = 0.75;
    const side = (surface.width / 2 + 0.1) / (far / (far - from)) + 0.85;
    const t = ease(this.glide);
    const [nx, nz] = [Math.sin(surface.yaw), Math.cos(surface.yaw)];
    root.position.x += (surface.x + nx * from - nz * side - root.position.x) * t;
    root.position.z += (surface.z + nz * from + nx * side - root.position.z) * t;
    root.rotation.y += turnBetween(root.rotation.y, surface.yaw + Math.PI - 0.7) * t;
  }

  private emitScent(): void {
    while (this.scent.length > 0 && this.scent[0].at <= this.time) {
      const { x, y, z, color } = this.scent.shift()!;
      this.effects.scent(x, y, z, color);
    }
  }

  private look(dt: number): void {
    // Au volant, la caméra reste accrochée : à trente mètres par seconde, elle prendrait trop de retard.
    this.focus.lerp(this.player, Math.min(1, dt * (this.ride ? 9 + Math.abs(this.ride.speed) * 1.2 : 9)));
    const base = this.cinema ?? this.base(dt);
    this.glide = Math.min(1, this.glide + dt / GLIDE);
    const page = this.view?.kind === 'page';
    this.shown = page ? Math.max(this.shown, Math.min(1, this.glide)) : Math.max(0, this.shown - dt * 4);
    this.shot = blend(this.origin, this.framed ?? base, ease(this.glide));

    const { camera, shot } = this;
    const away = distanceOf(shot);
    camera.fov = shot.fov;
    camera.near = Math.max(0.1, away * 0.04);
    camera.far = away + 900;
    camera.position.set(...positionOf(shot));
    if (!this.room && !this.framed) camera.position.y = Math.max(camera.position.y, Math.max(this.terrain.height(camera.position.x, camera.position.z), WATER_LEVEL) + 0.4);
    camera.lookAt(shot.x, shot.y, shot.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.sky.back = Math.max(0, away - 12);
    if (this.room) this.room.openTo(shot.yaw, dt);
    else {
      this.town.screens.update(dt, positionOf(shot), this.framed ? [shot.x, shot.y - 0.7, shot.z] : [this.player.x, this.player.y, this.player.z]);
      this.town.frame(camera, this.player, shot.yaw);
    }
    // Trop près, on verrait l'intérieur du renard.
    this.actor.root.visible = !this.tooClose && !this.trip?.aboard && camera.position.distanceTo(this.player) > 1.35;

    const { wall, hole } = this;
    if (wall) {
      hole.object.position.set(wall.x, wall.y + wall.height / 2, wall.z);
      hole.object.rotation.y = wall.yaw;
      hole.update(wall.width, wall.height, this.shown, page);
    } else hole.object.visible = false;
    if (this.shelving) this.notebook.update(this.shown, this.time, page);
    if (!page && this.shown === 0) {
      this.wall = null;
      this.shelving = false;
    }
    this.placeAnchor();
  }

  private placeAnchor(): void {
    const { anchor, spot } = this;
    if (!anchor || !spot) return;
    const { width, height } = this.screen;
    const p = new Vector3(spot.face?.x ?? spot.surface?.x ?? spot.x, (spot.y ?? 0) + (spot.marker ?? 1.6) + 0.75, spot.face?.z ?? spot.surface?.z ?? spot.z).project(this.camera);
    const half = anchor.offsetWidth / 2 + 10;
    const x = MathUtils.clamp(((p.x + 1) / 2) * width, half, Math.max(half, width - half));
    const y = MathUtils.clamp(((1 - p.y) / 2) * height, 120, height - 24);
    anchor.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  dispose(): void {
    this.disposed = true;
    this.boxes.dispose();
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const gesture of GESTURES) window.removeEventListener(gesture, this.wake);
    this.observer.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.room?.dispose();
    this.roomKit?.dispose();
    this.demolish();
    this.effects.dispose();
    this.kit.dispose();
    this.notebook.dispose();
    this.hole.dispose();
    this.line.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.veil.remove();
  }
}

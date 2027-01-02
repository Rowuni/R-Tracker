import { Mesh, PCFShadowMap, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Company } from './companies';
import { GameAudio } from './core/audio';
import { ColliderView, FrameClock } from './core/debug';
import type { Turbo } from './core/drive';
import { Effects } from './core/effects';
import { Input, type Command } from './core/input';
import { Pace } from './core/pace';
import { spread, type Job } from './core/job';
import type { Point } from './core/nav';
import { positionOf } from './core/shot';
import { CARS } from './models/cars';
import { BusTrip } from './play/bus-trip';
import { CameraRig } from './play/camera-rig';
import { Curtain } from './play/curtain';
import { Driving, type Summoned } from './play/driving';
import { Ducklings } from './play/ducklings';
import { Fox } from './play/fox';
import { Guide } from './play/guide';
import { Indoors } from './play/indoors';
import { Prompter } from './play/prompter';
import { Reader } from './play/reader';
import { Scenery } from './play/scenery';
import type { CityPlan, Deeds, EngineEvents, EngineOptions, Outfit, Stats, View, World } from './play/types';
import { Walking } from './play/walking';
import { Works, isFar, shiftBetween } from './play/works';
import type { Target } from './quests';
import type { Save, TimeMode, ViewMode } from './save';
import type { Tally, TallyId } from './tally';
import { waitingAt, type BusStop, type StopId } from './world/buses';
import { WATER_LEVEL, createLayout, type Layout } from './world/layout';
import type { Room, RoomData } from './world/room';
import type { Terrain } from './world/terrain';
import type { Town } from './world/town';
import type { Find } from './world/town/finds';
import { FALL } from './world/town/offers';
import type { Spot } from './world/zone';

/** Rayon à bâtir avant de lever le rideau, à la descente du bus. */
const ARRIVAL = 170;
/** Plus loin de l'abri, on ne montre pas le trajet. */
const AT_STOP = 8;
/** Une journée de jeu, en secondes. */
const DAY_LENGTH = 14 * 60;
const FIXED_HOURS: Partial<Record<TimeMode, number>> = { day: 11.5, sunset: 19.3, night: 23 };
/** Ce qui autorise le son dans un navigateur. */
const GESTURES = ['keydown', 'pointerdown'] as const;

/** Le jeu lui-même, sans rien savoir de React : il reçoit des données et annonce ce qui se passe. */
export class Engine {
  readonly audio = new GameAudio();
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly effects = new Effects();
  private readonly events: EngineEvents;
  private readonly input: Input;
  private readonly save: Save;
  private readonly scenery: Scenery;
  private readonly curtain = new Curtain();
  private readonly fox: Fox;
  private readonly rig: CameraRig;
  private readonly reader: Reader;
  private readonly prompter: Prompter;
  private readonly guides: Guide;
  private readonly ducklings: Ducklings;
  private readonly walking: Walking;
  private readonly driving: Driving;
  private readonly bus: BusTrip;
  private readonly indoors: Indoors;
  private readonly works: Works;
  private readonly boxes = new ColliderView();
  private readonly clock = new FrameClock();
  private readonly observer: ResizeObserver;
  private city: CityPlan = { lots: {}, size: [1, 1], open: true };
  private foundGrapes: readonly number[];
  private foundDucklings: readonly number[];
  /** Offres à trier, dans l'ordre où elles se cachent en ville. */
  private offers: readonly string[] = [];
  private hour = 10;
  private timeMode: TimeMode;
  private last = 0;
  private frame = 0;
  private drawn = 0;
  private paused = false;
  private disposed = false;
  /** Rue affichée, et prochain moment où la relire. */
  private street: string | null = null;
  private streetAt = -Infinity;
  private readonly pace = new Pace();
  private drawings = 0;
  /** Neige, pétales et feuilles tombent. */
  private falling = true;
  /** Dans un bâtiment ou dans le bus. */
  private away = false;

  constructor(container: HTMLElement, { save, day, data, events, season }: EngineOptions) {
    this.container = container;
    this.save = save;
    this.events = events;
    this.foundGrapes = save.grapes.day === day ? save.grapes.found : [];
    this.foundDucklings = save.ducklings;
    this.timeMode = save.time;
    this.effects.onRocket = (what) => this.audio.play(what);
    this.renderer = this.createRenderer(save.shadows);
    const canvas = this.renderer.domElement;
    container.append(canvas, this.curtain.element);
    this.scene.add(this.effects.object, this.boxes.object);

    this.input = new Input(canvas, save.keys, (command) => this.command(command), (x, y) => this.tap(x, y), (key) => events.onPad(key), (id) => events.onPadUsed(id));
    this.input.enabled = false;
    const { audio, effects, input, curtain, scene } = this;
    const scenery = this.scenery = new Scenery({ scene, audio, effects, events, input, season });
    const screen = () => this.screen;
    const fox = this.fox = new Fox(scenery);
    fox.wear(save);
    const rig = this.rig = new CameraRig(fox, scenery, save.view, screen);
    this.reader = new Reader(fox, scenery, rig, screen);
    const prompter = this.prompter = new Prompter(fox, scenery, rig, screen);
    const guide = this.guides = new Guide(fox, scenery);
    const ducklings = this.ducklings = new Ducklings(fox, scenery);
    const crew = { fox, scenery, rig, curtain, guide, ducklings, prompter };
    this.walking = new Walking(fox, scenery);
    this.driving = new Driving(crew, save.garage);
    this.bus = new BusTrip({ ...crew, ready: () => this.arrivalReady() });
    this.indoors = new Indoors(crew, data);
    this.works = new Works(fox, scenery, day, () => ({ grapes: this.foundGrapes, ducklings: this.foundDucklings, garage: this.driving.stored }));
    this.observer = new ResizeObserver(() => this.resize());
  }

  /** Bâtit la ville sans figer la page, puis prépare la carte graphique : au lever du rideau, tout est prêt. */
  async load(companies: readonly Company[], city: CityPlan, onProgress: (done: number) => void): Promise<boolean> {
    const { fox, save, works } = this;
    const alive = () => !this.disposed;
    this.indoors.companies = companies;
    this.setCity(city);
    const layout = createLayout(city.size, city.lab);
    if (save.position) {
      fox.position.set(save.position.x, 0, save.position.z);
      fox.heading = save.position.yaw;
    }
    if (layout.lab) {
      fox.position.set(layout.lab.plaza.x + 12, 0, layout.lab.plaza.z);
      fox.heading = Math.PI / 2;
    }
    let world: World | null = null;
    const whole = (function* build(): Job {
      world = yield* works.build({ layout, companies, city, onProgress });
    })();
    if (!(await spread(whole, alive)) || !world) return false;
    this.install(world);
    this.rig.behind();
    this.rig.settle();
    this.rig.reset();
    this.foundDucklings.forEach(() => this.ducklings.adopt());

    this.observer.observe(this.container);
    this.resize();
    this.update(0);
    await this.warm();
    if (!alive()) return false;
    onProgress(1);
    this.play();
    return true;
  }

  // Ce que l'interface et les tests lisent.

  get player(): Vector3 {
    return this.fox.position;
  }

  get deeds(): Deeds {
    return this.fox.deeds;
  }

  get layout(): Layout {
    return this.scenery.layout;
  }

  get terrain(): Terrain {
    return this.scenery.terrain;
  }

  get town(): Town {
    return this.scenery.town;
  }

  get room(): Room | null {
    return this.scenery.room;
  }

  get companies(): readonly Company[] {
    return this.indoors.companies;
  }

  get streets(): Town['named'] {
    return this.town.named;
  }

  /** La ville est bâtie et le jeu tourne. */
  get ready(): boolean {
    return this.frame !== 0;
  }

  get inside(): boolean {
    return this.room !== null;
  }

  get open(): boolean {
    return this.city.open;
  }

  get goal(): Point | null {
    return this.guides.goal;
  }

  get finds(): readonly Find[] {
    return this.town.hidden;
  }

  /** Position dehors, même quand on est dans une pièce. */
  get outside(): { x: number; z: number; yaw: number } {
    return this.fox.outside;
  }

  /** Vitesse au volant, en m/s ; 0 à pied. */
  get speed(): number {
    return this.fox.speed;
  }

  get turbo(): Turbo | null {
    return this.fox.ride?.turbo ?? null;
  }

  get noclip(): boolean {
    return this.scenery.noclip;
  }

  get collidersShown(): boolean {
    return this.boxes.object.visible;
  }

  /** Nom de la carte graphique, pour un rapport de bug. */
  get graphics(): string {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  }

  stats(): Stats {
    const { render, memory, programs } = this.renderer.info;
    const { x, y, z } = this.player;
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      ...this.clock.read(), calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0,
      pixels: this.renderer.getPixelRatio(), buildings: this.companies.length, obstacles: this.scenery.zone.colliders.size, position: { x, y, z }, hour: this.hour, memory: heap ? heap.usedJSHeapSize / 1_048_576 : null,
    };
  }

  // Ce que l'interface demande.

  /** `announce` : montre les nouvelles entreprises en train d'apparaître. */
  setCompanies(companies: readonly Company[], city: CityPlan, announce: boolean): void {
    const [before, addresses] = [this.companies, this.city];
    this.indoors.companies = companies;
    this.setCity(city);
    const layout = createLayout(city.size, city.lab);
    if (layout.id === this.layout.id) this.works.cancel();
    else this.works.extend(announce ? { layout, companies: before, city: addresses } : { layout, companies, city }, announce);
    if (city.open !== addresses.open) {
      this.town.setBridge(city.open, announce);
      if (city.open && announce) this.audio.play('build');
      if (!city.open && !this.room) this.rig.settle();
      this.guides.refresh();
    }
    this.populate(announce);
  }

  setOffers(offers: readonly string[]): void {
    this.offers = offers;
    this.town.crew.offers.set(offers, this.outside);
  }

  /** La pièce suit le suivi ; pendant une lecture, elle attend que la page soit refermée. */
  refreshRoom(data: RoomData): void {
    this.indoors.refresh(data, this.reader.view !== null);
  }

  wear(outfit: Outfit): void {
    this.fox.wear(outfit);
  }

  configure({ sound, music, shadows, quality, turning, falling, time, keys, owned, scent }: Pick<Save, 'sound' | 'music' | 'shadows' | 'quality' | 'turning' | 'falling' | 'time' | 'keys' | 'owned' | 'scent'>): void {
    this.pace.choose(quality);
    this.lighten();
    this.rig.turning = turning;
    this.falling = falling;
    this.guides.scentFor = scent;
    this.input.bind(keys);
    this.walking.boots = owned.includes('boots');
    this.audio.configure({ sound, music });
    this.timeMode = time;
    const { shadowMap } = this.renderer;
    if (shadowMap.enabled === shadows) return;
    shadowMap.enabled = shadows;
    this.scenery.world?.sky.shadows(shadows);
    this.scene.traverse((o) => {
      if (o instanceof Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true;
    });
  }

  /** Une fenêtre est ouverte : le décor continue, le joueur ne répond plus. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.enabled = !paused && this.scenery.world !== null;
    if (paused) {
      this.fox.walkTo = null;
      this.input.release();
    } else this.renderer.domElement.focus({ preventScroll: true });
  }

  show(view: View | null): void {
    if (this.reader.show(view) && !view) this.indoors.catchUp();
  }

  setMode(mode: ViewMode): void {
    if (mode === this.rig.mode) return;
    this.rig.setMode(mode);
    this.reader.stage();
  }

  follow(element: HTMLElement | null): void {
    this.prompter.follow(element);
  }

  locate(target: Target): Point | null {
    return this.guides.locate(target);
  }

  guide(target: Target | null): void {
    this.guides.aim(target);
  }

  /** Éclaire un succès dans la vitrine. */
  highlight(id: string | null): void {
    this.room?.highlight(id);
  }

  /** Retour à la case départ, sans rideau : la partie recommence. */
  goHome(): void {
    this.leaveAll();
    this.fox.backToStart();
  }

  travel(target: { x: number; z: number; yaw?: number }): void {
    const { fox, rig } = this;
    this.curtain.fade(() => {
      this.leaveAll();
      fox.position.set(target.x, 1, target.z);
      fox.heading = target.yaw ?? fox.heading;
      rig.behind();
      rig.snap();
      this.ducklings.forgetTrail();
      this.guides.refresh();
    }, () => this.arrivalReady(), () => {
      rig.settle();
      this.effects.puff(fox.position.x, fox.position.y, fox.position.z, 0xffffff, 12);
    });
  }

  count(id: TallyId): void {
    this.scenery.counter.add(id);
  }

  /** Ce qui s'est passé depuis le dernier appel. */
  takeTally(): Tally {
    return this.scenery.counter.take();
  }

  /** Prend le bus à l'arrêt le plus proche, jusqu'à celui-ci. */
  takeBus(to: StopId): void {
    const { town, player } = this;
    const away = (stop: BusStop) => Math.hypot(stop.x - player.x, stop.z - player.z);
    const [from] = [...town.stops].sort((a, b) => away(a) - away(b));
    const target = town.stops.find((stop) => stop.id === to);
    if (!target || this.room || this.curtain.closed || this.bus.busy) return;
    this.count('buses');
    if (this.rig.calm.matches || away(from) > AT_STOP) {
      this.travel({ ...waitingAt(target), yaw: target.yaw });
      return;
    }
    this.driving.hopOff(false);
    this.fox.setFlying(false);
    this.prompter.clear();
    this.bus.start(from, target);
  }

  celebrate(kind: 'applied' | 'accepted' | 'small'): void {
    const { x, y, z } = this.player;
    this.audio.play('success');
    this.effects.confetti(x, y + 1.2, z, kind === 'small' ? 40 : 130);
    if (kind === 'accepted') this.fireworks(24);
  }

  /** Tire des fusées à côté du renard ; faux dans une pièce. */
  fireworks(count = 14): boolean {
    if (this.room) return false;
    this.audio.unlock();
    const { x, z } = this.rig.skyward();
    this.effects.fireworks(x, this.player.y, z, count, count > 3 ? 14 : 3);
    this.rig.lookUp(2.6 + (count - 1) * 0.55);
    return true;
  }

  interact(): void {
    const { spot } = this.prompter;
    if (this.paused || this.curtain.closed) return;
    if (this.fox.ride) {
      if (spot?.action.type === 'garage') this.driving.useGarage();
      else this.driving.hopOff();
    } else if (spot) this.act(spot);
  }

  // Outils de la console.

  /** Règle l'heure, tant que le temps de la ville n'est pas fixé par les réglages. */
  setHour(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
  }

  cheat({ noclip = this.noclip, haste = this.walking.haste }: { noclip?: boolean; haste?: number }): void {
    // On retombe sur ses pattes, hors des murs où l'on se trouvait.
    if (this.noclip && !noclip) this.rig.settle();
    if (noclip) this.fox.setFlying(false);
    this.scenery.noclip = noclip;
    this.walking.haste = haste;
  }

  /** Fait tomber une étoile filante ; faux s'il n'y a pas d'offre à y mettre, ou pas de place. */
  wish(): boolean {
    return this.room === null && this.town.crew.offers.fall(this.player, true);
  }

  showColliders(on: boolean): void {
    this.boxes.object.visible = on;
  }

  /** Fait apparaître une voiture ou un vélo devant le renard. */
  summon(what: Summoned): boolean {
    return this.driving.summon(what);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const gesture of GESTURES) window.removeEventListener(gesture, this.wake);
    this.observer.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.indoors.dispose();
    this.scenery.demolish();
    this.boxes.dispose();
    this.effects.dispose();
    this.reader.dispose();
    this.guides.line.dispose();
    this.scenery.kit.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.curtain.element.remove();
  }

  private createRenderer(shadows: boolean): WebGLRenderer {
    // Transparent : une page HTML se lit à travers le tableau qui l'affiche.
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x1d2433, 1);
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.className = 'block size-full touch-none outline-none';
    renderer.domElement.tabIndex = -1;
    return renderer;
  }

  private get screen(): { width: number; height: number } {
    return { width: this.container.clientWidth || 1, height: this.container.clientHeight || 1 };
  }

  private setCity(city: CityPlan): void {
    this.city = city;
    this.scenery.open = city.open;
  }

  private install(world: World): void {
    world.sky.shadows(this.renderer.shadowMap.enabled);
    this.scenery.install(world);
  }

  /** Dessine tout une fois, hors champ compris : la carte graphique a tout avant que l'on joue. */
  private async warm(): Promise<void> {
    const { scene, renderer, town, scenery: { kit }, rig: { camera, shot } } = this;
    const samples = kit.samples();
    samples.position.copy(camera.position);
    scene.add(samples);
    town.ghosts(true);
    // Tout ce qui est bâti, même derrière la caméra.
    town.frame(camera, this.player, shot.yaw, true);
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
    town.ghosts(false);
    scene.remove(samples);
  }

  private play(): void {
    document.addEventListener('visibilitychange', this.onVisibility);
    for (const gesture of GESTURES) window.addEventListener(gesture, this.wake);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
    this.input.enabled = !this.paused;
    // Repère pour les tests et les captures.
    (this.renderer.domElement as HTMLCanvasElement & { engine?: Engine }).engine = this;
  }

  private populate(announce: boolean): void {
    const opened = this.town.setCompanies(this.companies, this.city.lots, announce);
    if (opened.length > 0) {
      this.audio.play('build');
      this.events.onOpened(opened[0]);
    }
    this.guides.refresh();
    // Bâtiment apparu à l'endroit où se trouve le joueur.
    if (!this.room && !this.fox.flying) this.rig.settle();
  }

  /** Quand l'agrandissement est prêt, la nouvelle ville remplace l'ancienne. */
  private expand(): void {
    const done = this.works.advance();
    if (!done) return;
    const { fox, scenery, layout } = this;
    const shift = shiftBetween(layout, done.world.layout);
    // L'île d'en face s'écarte quand la ville grandit : on se déplace avec elle.
    const follow = (p: Point) => { if (isFar(p.x, layout)) p.x += shift; };
    scenery.demolish();
    this.bus.end();
    this.driving.hopOff(false);
    if (!this.room) {
      follow(fox.position);
      this.ducklings.shift(follow);
    }
    if (scenery.door) {
      scenery.door = { ...scenery.door };
      follow(scenery.door);
    }
    fox.walkTo = null;
    this.prompter.clear();
    this.install(done.world);
    this.populate(done.announce);
    this.setOffers(this.offers);
  }

  /** Descend de tout, et ressort de partout. */
  private leaveAll(): void {
    this.bus.end();
    this.driving.hopOff(false);
    this.fox.setFlying(false);
    this.indoors.close();
  }

  /** À l'arrivée, le quartier est peut-être encore à bâtir : le rideau attend. */
  private arrivalReady(): boolean {
    const { sectors } = this.town;
    if (sectors.ready(this.player, ARRIVAL)) return true;
    sectors.stream(this.player, 40);
    return false;
  }

  private readonly onVisibility = (): void => {
    this.audio.suspend(document.hidden);
    this.last = performance.now();
  };

  /** Le premier geste suffit à lancer la musique, même si l'on ne fait que marcher. */
  private readonly wake = (): void => this.audio.unlock();

  private command(command: Command): void {
    this.audio.unlock();
    if (this.bus.busy) {
      if (command === 'interact' || command === 'jump' || command === 'menu') this.bus.hurry();
      return;
    }
    if (command === 'interact') this.interact();
    else if (command !== 'jump' && command !== 'sniff' && command !== 'turn') this.events.onCommand(command);
    else if (this.paused) return;
    else if (command === 'jump') this.walking.jump();
    else if (command === 'sniff') this.guides.sniff();
    else this.rig.turn();
  }

  private act({ id, action }: Spot): void {
    this.fox.walkTo = null;
    switch (action.type) {
      case 'enter': this.indoors.enter(action.place); return;
      case 'leave': this.indoors.leave(); return;
      case 'duckling': this.adopt(action.index); return;
      case 'drive': this.driving.hopIn(action.car); return;
      case 'garage':
        if (action.stored) {
          this.driving.useGarage();
          return;
        }
        break;
      case 'sleep': this.sleep(); break;
      case 'plot': case 'offer': this.audio.play('paper'); break;
      default:
    }
    this.events.onAction(action, id);
  }

  private adopt(index: number): void {
    if (!this.town.takeDuckling(index)) return;
    this.foundDucklings = [...this.foundDucklings, index];
    this.ducklings.adopt();
    this.audio.play('quack');
    this.prompter.clear();
    this.events.onDuckling(index);
  }

  private sleep(): void {
    this.curtain.fade(() => {
      this.hour = this.hour >= 7 && this.hour < 20 ? 21.5 : 8;
    });
  }

  /** Clic sur le sol : le renard y va. */
  private tap(clientX: number, clientY: number): void {
    this.audio.unlock();
    this.renderer.domElement.focus({ preventScroll: true });
    if (this.paused || this.reader.view || this.fox.ride) return;
    const { player, prompter: { spot } } = this;
    const hit = this.groundAt(clientX, clientY);
    if (!hit || hit.distanceTo(player) > 70) return;
    if (spot && Math.hypot(spot.x - hit.x, spot.z - hit.z) < 1.8) {
      this.interact();
      return;
    }
    this.fox.walkTo = { x: hit.x, z: hit.z, stuck: 0 };
    this.effects.puff(hit.x, Math.max(hit.y, player.y), hit.z, 0xffc531, 5);
  }

  /** Point du sol, à la hauteur du renard, sous cet endroit de l'écran. */
  private groundAt(clientX: number, clientY: number): Vector3 | null {
    const rect = this.container.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), this.rig.camera);
    return ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -Math.max(this.player.y, WATER_LEVEL)), new Vector3());
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.rig.camera.aspect = w / h;
    this.reader.stage();
  }

  private readonly loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    this.curtain.step(now);
    // Une page est ouverte : 30 images par seconde suffisent au décor.
    if (this.reader.shown === 1 && !this.curtain.closed && now - this.drawn < 30) return;
    const spent = this.drawn > 0 ? now - this.drawn : 0;
    if (spent > 0) this.clock.add(spent);
    this.drawn = now;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    if (this.drawings++ % this.pace.load.shadows === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.rig.camera);
    this.reader.render(this.renderer);
    this.adapt(spent);
  };

  /** Ordinateur trop lent : une image plus légère plutôt que des saccades. */
  private adapt(ms: number): void {
    if (this.reader.shown > 0 || this.curtain.closed || document.hidden) this.pace.skip();
    else if (this.pace.add(ms)) this.lighten();
  }

  /** Applique la qualité choisie : netteté, et fréquence des ombres. */
  private lighten(): void {
    const { renderer, pace: { load } } = this;
    renderer.shadowMap.autoUpdate = load.shadows === 1;
    renderer.shadowMap.needsUpdate = true;
    const ratio = Math.min(window.devicePixelRatio, 2) * load.ratio;
    if (renderer.getPixelRatio() === ratio) return;
    renderer.setPixelRatio(ratio);
    this.resize();
  }

  private update(dt: number): void {
    const { scenery, fox } = this;
    scenery.time += dt;
    scenery.counter.add('seconds', dt);
    scenery.kit.time.value = scenery.time;
    this.passTime(dt);
    this.bus.update(dt);
    // La manette ne se lit qu'en la demandant.
    if (this.bus.busy) this.input.read();
    else if (!this.curtain.closed) this.move(dt);
    if (this.room) this.indoors.update(dt);
    else {
      this.town.update(dt, scenery.time, fox.position, fox.speed);
      const { offers } = this.town.crew;
      // On lève les yeux pour la voir passer, sauf au volant.
      if (offers.takeLaunch() && !fox.ride) this.rig.lookUp(FALL);
      if (offers.takeLanding()) this.events.onStar();
    }
    this.feelWind();
    this.placeActors(dt);
    this.readStreet();
    this.prompter.update({ idle: this.paused || this.curtain.closed || this.bus.busy, watching: this.reader.view !== null || this.bus.busy });
    this.look(dt);
    this.guides.update();
    this.boxes.update(scenery.time, scenery.zone.colliders, fox.position.x, fox.position.z);
    this.expand();
    this.paintSky(dt);
    this.effects.update(dt);
  }

  /** Sortir d'un bâtiment ou descendre du bus, c'est changer de lieu : d'autres offres ont pu se cacher entre-temps. */
  private feelWind(): void {
    const away = this.room !== null || this.bus.busy;
    if (this.away && !away && this.town.crew.offers.shuffle(this.scenery.time, this.player)) this.events.onShuffle();
    this.away = away;
  }

  private passTime(dt: number): void {
    const fixed = FIXED_HOURS[this.timeMode];
    if (this.timeMode === 'real') {
      const now = new Date();
      this.hour = now.getHours() + now.getMinutes() / 60;
    } else if (fixed !== undefined) this.hour += (fixed - this.hour) * Math.min(1, dt * 2);
    else this.hour = (this.hour + (dt * 24) / DAY_LENGTH) % 24;
  }

  private move(dt: number): void {
    const { fox, rig, reader } = this;
    if (fox.ride) this.driving.steer(dt, fox.ride);
    else this.walking.move(dt, { view: rig.facing, speaker: reader.speaker, free: reader.view === null });
    if (!this.room) this.harvest();
  }

  /** Croque les raisins à portée de museau. */
  private harvest(): void {
    const { x, y, z } = this.player;
    const index = this.town.takeGrapes(x, y, z);
    if (index === null) return;
    this.foundGrapes = [...this.foundGrapes, index];
    this.audio.play('pick');
    this.events.onGrapes(index);
  }

  private placeActors(dt: number): void {
    const { fox, scenery: { time } } = this;
    const { actor, ride, blades } = fox;
    if (ride) {
      const { bike } = CARS[ride.kind];
      this.driving.place(ride);
      // Assis au volant, il suit la route du regard ; à vélo, il pédale.
      actor.update(dt, time, bike ? { speed: Math.abs(ride.speed), cycling: true } : { speed: 0, driving: true });
      if (blades) blades.rotation.y += dt * (1.2 + Math.abs(ride.speed) * 0.7);
      if (bike) this.ducklings.update(dt);
      return;
    }
    actor.root.position.copy(fox.position);
    actor.root.rotation.y = fox.heading;
    actor.update(dt, time, { speed: fox.pace, swimming: fox.swimming, airborne: !fox.grounded && !fox.swimming, flying: fox.flying, attentive: this.reader.view !== null });
    if (blades) blades.rotation.y += dt * (fox.flying ? 24 : 1.2 + fox.pace * 0.7);
    this.reader.seat();
    this.ducklings.update(dt);
  }

  /** Dit le nom de la rue quand on en change ; entre deux rues, le dernier reste affiché un instant. */
  private readStreet(): void {
    const { time } = this.scenery;
    if (this.room || time - this.streetAt < 0.4) return;
    this.streetAt = time;
    const street = this.town.streetAt(this.player.x, this.player.z);
    if (street === this.street) return;
    this.street = street;
    this.events.onStreet(street);
  }

  private look(dt: number): void {
    const { rig, reader, fox, room, town } = this;
    rig.update(dt);
    reader.update(dt);
    const { camera, shot, framed } = rig;
    if (room) room.openTo(shot.yaw, dt);
    else {
      town.screens.update(dt, positionOf(shot), framed ? [shot.x, shot.y - 0.7, shot.z] : [fox.position.x, fox.position.y, fox.position.z]);
      town.frame(camera, fox.position, shot.yaw);
    }
    // Trop près, on verrait l'intérieur du renard.
    fox.actor.root.visible = !reader.tooClose && !this.bus.aboard && camera.position.distanceTo(fox.position) > 1.35;
    this.prompter.placeBubble();
  }

  private paintSky(dt: number): void {
    const { scenery: { world, room, time }, hour, player, rig } = this;
    if (!world || room) return;
    world.town.hour = hour;
    world.sky.back = rig.back;
    world.sky.update(dt, hour, player);
    world.water.update(time, world.sky, player);
    if (rig.calm.matches || !this.falling) world.weather.points.visible = false;
    else world.weather.update(time, player, world.sky.night);
  }
}

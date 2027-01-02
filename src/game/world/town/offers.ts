import { AdditiveBlending, BoxGeometry, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { KitOptions } from '../../core/kit';
import { random, seedOf, type Model } from '../../core/model';
import type { Point } from '../../core/nav';
import { BOTTLE, NOTICE_BOARD, POSTER, POSTER_AT, SCROLL, STAR } from '../../models/offers';
import { WIND, alternate, hideOffers, leastSeen, type Hideout, type HideoutKind, type OfferKind } from '../../offers';
import { ESPLANADE, ROAD, SERVICE_SITES, SHORE_LINE, WATER_LEVEL, doorstep, within } from '../layout';
import { PROP } from '../recipes';
import { SIDEWALK, STREET, crosswalks } from '../surfaces';
import type { Site } from './site';

const GOLD = 0xffd35c;
const FINE: KitOptions = { voxel: 0.0625, sheltered: true };
const LOOKS: Readonly<Record<OfferKind, { model: Model; lift: number; marker: number }>> = {
  poster: { model: POSTER, lift: POSTER_AT.y, marker: 2.9 },
  scroll: { model: SCROLL, lift: 0.45, marker: 1.3 },
  bottle: { model: BOTTLE, lift: 0.05, marker: 1.2 },
  star: { model: STAR, lift: 0.5, marker: 2 },
};

/** Panneaux d'affichage : combien, à quelle distance de la place, et entre eux. */
const BOARDS = { count: 8, reach: 175, apart: 34 } as const;
const SCROLLS = 14;
/** Le long de la plage de la place ; une bouteille s'échoue au ras de l'eau. */
const BOTTLES = [-31, -47, -63, -90];
/** À cette distance, une offre scintille pour se faire remarquer. */
const TWINKLE = 45;
/** Chute de l'étoile, en secondes ; elle s'allume haut dans le ciel, devant la caméra, et file vers l'endroit où elle tombe. */
export const FALL = 3.6;
const SKY = { away: 340, up: 150 } as const;
/** Elle tombe n'importe où en ville, sauf à cette distance du renard. */
const APART = 45;
/** Elle se voit un peu plus grande de loin : d'une fois sa taille par tant de mètres. */
const SWELL = { every: 80, most: 4.5 } as const;
/** Hauteur de son faisceau, visible par-dessus les toits. */
const BEAM = 170;
/** Longueur de sa traînée, en part du faisceau. */
const TAIL = 0.34;
const UP = new Vector3(0, 1, 0);
/** Nuit noire, puis petit matin. */
const [DARK, DAWN] = [0.7, 0.35];

interface Star {
  id: string;
  object: Object3D;
  land: Vector3;
  /** D'où elle part, depuis l'endroit où elle tombe. */
  from: Vector3;
  /** Secondes depuis son départ. */
  age: number;
  /** Demandée par la console : le matin ne l'éteint pas. */
  kept: boolean;
}

/** Les offres à trier, que le vent a dispersées dans la ville. */
export class Offers {
  private readonly site: Site;
  /** Panneaux d'affichage : toujours aux mêmes endroits, choisis avant les arbres et les lampadaires. */
  boards: readonly Hideout[] = [];
  private hideouts: readonly Hideout[] = [];
  private waiting: readonly string[] = [];
  private places = new Map<string, number>();
  /** Tour où chaque cachette a servi, et nombre de fois où chaque offre a été cachée. */
  private readonly used = new Map<number, number>();
  private readonly seen = new Map<string, number>();
  private turn = 0;
  private turnedAt = 0;
  private readonly objects = new Map<string, Object3D>();
  private readonly beam: Mesh<BoxGeometry, MeshBasicMaterial>;
  private star: Star | null = null;
  private launched = false;
  private landed = false;
  /** Secondes avant l'étoile de cette nuit ; null : elle est déjà tombée, ou il fait jour. */
  private wait: number | null = null;
  private night = false;
  private twinkleAt = 0;

  constructor(site: Site) {
    this.site = site;
    const [shape, light] = [new BoxGeometry(1.1, BEAM, 1.1), new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, fog: false })];
    this.beam = new Mesh(shape, light);
    this.beam.visible = false;
    site.root.add(this.beam);
    site.owned.push(shape, light);
  }

  /** Choisit toutes les cachettes : ensuite, rien n'y pousse. */
  reserve(): void {
    const rand = random(seedOf(`${this.site.day}:offres`));
    this.boards = this.boardSpots();
    this.site.scatter(NOTICE_BOARD, 'notice-board', this.boards.map(({ x, z, yaw }) => ({ x, z, yaw, y: this.site.ground(x, z) })), { ...PROP, solid: true });
    const loose = [this.scrollSpots(rand), this.bottleSpots()];
    loose.flat().forEach(({ x, z }) => this.site.taken.add(x, z, 1.6));
    const shuffle = (spots: readonly Hideout[]) => spots.map((spot) => ({ spot, rank: rand() })).sort((a, b) => a.rank - b.rank).map(({ spot }) => spot);
    this.hideouts = alternate([this.boards, ...loose].map(shuffle));
  }

  /** Sur un trottoir du centre, face à la rue, loin des portes et des passages piétons. */
  private boardSpots(): Hideout[] {
    const { site } = this;
    const plan = site.layout.near;
    const doors = [...SERVICE_SITES.map((s) => doorstep(s.x, s.z, s.yaw, 3.5)), ...site.stops];
    const boards: Hideout[] = [];
    const near = (list: readonly Point[], p: Point, reach: number) => list.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < reach);
    const streets = [...plan.streets].sort((a, b) => Math.hypot(a.middle.x, a.middle.z) - Math.hypot(b.middle.x, b.middle.z));
    for (const street of streets) {
      if (boards.length === BOARDS.count || Math.hypot(street.middle.x, street.middle.z) > BOARDS.reach) break;
      const crossings = street.avenue ? crosswalks(plan, street) : [];
      const spot = [0.5, 0.42, 0.58, 0.34, 0.66].flatMap((share) => ([1, -1] as const).map((side) => ({ at: share * street.length, side }))).map(({ at, side }): Hideout | null => {
        const p = street.beside(at, side * (ROAD / 2 + 0.85));
        if (crossings.some((c) => Math.abs(c - at) < 4.5) || site.doorsOf(street, side).some((door) => Math.abs(door - at) < 4.4)) return null;
        if (site.surfaces.at(p.x, p.z) !== SIDEWALK || site.surfaces.at(p.x, p.z, 0.4) === STREET || within(ESPLANADE, p.x, p.z, 1)) return null;
        if (near(doors, p, 8) || near(boards, p, BOARDS.apart) || site.taken.hits(p.x, p.z, 1)) return null;
        const road = street.beside(at, 0);
        return { ...p, kind: 'poster', yaw: Math.atan2(road.x - p.x, road.z - p.z) };
      }).find((found) => found !== null);
      if (spot) boards.push(spot);
    }
    return boards;
  }

  /** Un papier sur trois roule au milieu d'une rue ; les autres se cachent derrière les maisons. */
  private scrollSpots(rand: () => number): Hideout[] {
    const { layout: { town, near } } = this.site;
    const between = (a: number, b: number) => a + rand() * (b - a);
    const streets = near.streets.filter(({ middle }) => Math.hypot(middle.x, middle.z) < 170);
    const draw = (i: number): Point => {
      const street = streets[Math.floor(rand() * streets.length)];
      return i % 3 === 0 && street ? street.beside(between(6, street.length - 6), between(-0.8, 0.8)) : { x: between(Math.max(town.west, -160), Math.min(town.east, 160)), z: between(Math.max(town.north, -160), town.south) };
    };
    const spots: Hideout[] = [];
    for (let i = 0; i < SCROLLS; i++) {
      for (let attempt = 0; attempt < 60; attempt++) {
        const p = draw(i);
        if (!this.site.vacant(p.x, p.z) || spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 18)) continue;
        spots.push({ ...p, kind: 'scroll', yaw: rand() * 6 });
        break;
      }
    }
    return spots;
  }

  private bottleSpots(): Hideout[] {
    const { site } = this;
    return BOTTLES.flatMap((x): Hideout[] => {
      for (let z = SHORE_LINE + 3; z < SHORE_LINE + 40; z += 0.25) {
        if (site.height(x, z) > WATER_LEVEL + 0.5) continue;
        return site.taken.hits(x, z - 0.4, 0.6) ? [] : [{ x, z: z - 0.4, kind: 'bottle', yaw: x }];
      }
      return [];
    });
  }

  /** Les offres à trier, dans l'ordre où elles se cachent : les nouvelles prennent la place de celles qui viennent d'être triées. */
  set(waiting: readonly string[], player: Point): void {
    this.waiting = waiting;
    const known = new Set(waiting);
    if (this.star && !known.has(this.star.id)) this.dropStar();
    for (const [id, index] of this.places) {
      if (known.has(id)) continue;
      this.used.set(index, this.turn);
      this.remove(id);
    }
    this.hide(player);
  }

  /** Le vent a tourné : d'autres offres, dans d'autres cachettes. Faux si c'est trop tôt, ou s'il n'y a rien à déplacer. */
  shuffle(time: number, player: Point): boolean {
    if (time - this.turnedAt < WIND || this.places.size === 0) return false;
    this.turnedAt = time;
    this.turn++;
    for (const [id, index] of this.places) {
      this.used.set(index, this.turn);
      this.remove(id, false);
    }
    this.places = new Map();
    this.hide(player);
    return true;
  }

  /** Remplit les places libres ; l'étoile garde la sienne. */
  private hide(player: Point): void {
    const waiting = leastSeen(this.waiting.filter((id) => id !== this.star?.id), this.seen);
    this.places = hideOffers(waiting, this.hideouts, { before: this.places, used: this.used, player });
    for (const id of [...this.objects.keys()]) if (!this.places.has(id)) this.remove(id, false);
    for (const [id, index] of this.places) {
      if (this.objects.has(id)) continue;
      this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
      this.show(id, this.hideouts[index]);
    }
  }

  /** Offres trouvables en ce moment, étoile comprise. */
  get list(): (Point & { id: string; kind: OfferKind })[] {
    const hidden = [...this.places].map(([id, index]) => ({ id, kind: this.hideouts[index].kind, x: this.hideouts[index].x, z: this.hideouts[index].z }));
    return this.star && this.star.age >= FALL ? [...hidden, { id: this.star.id, kind: 'star', x: this.star.land.x, z: this.star.land.z }] : hidden;
  }

  private make(kind: OfferKind): Object3D {
    return this.site.kit.object(LOOKS[kind].model, FINE, `offer:${kind}`);
  }

  private show(id: string, { kind, x, z, yaw }: Hideout): void {
    const object = this.make(kind);
    const floor = this.site.ground(x, z);
    const ahead = kind === 'poster' ? POSTER_AT.z : 0;
    object.position.set(x + Math.sin(yaw) * ahead, floor + LOOKS[kind].lift, z + Math.cos(yaw) * ahead);
    object.rotation.y = yaw;
    object.userData = { kind, y: object.position.y } satisfies { kind: HideoutKind; y: number };
    this.site.root.add(object);
    this.objects.set(id, object);
    this.offer(id, kind, { x, z }, floor);
  }

  private offer(id: string, kind: OfferKind, { x, z }: Point, floor: number): void {
    this.site.setPassing(`offer-${id}`, { id: `offer-${id}`, x, z, y: floor, radius: 2.3, action: { type: 'offer', id, kind }, marker: LOOKS[kind].marker });
  }

  private remove(id: string, sparkle = true): void {
    const object = this.objects.get(id);
    this.site.setPassing(`offer-${id}`, null);
    if (!object) return;
    this.site.root.remove(object);
    this.objects.delete(id);
    if (sparkle) this.site.effects.sparkle(object.position.x, object.position.y + 0.3, object.position.z, GOLD);
  }

  // L'étoile filante.

  /** Fait tomber une étoile en ville ; faux s'il ne reste aucune offre à lui confier. */
  fall(player: Point, kept = false): boolean {
    if (this.star) return false;
    const id = leastSeen(this.waiting, this.seen).find((offer) => !this.places.has(offer));
    const land = id === undefined ? null : this.landing(player);
    if (id === undefined || !land) return false;
    const object = this.make('star');
    this.site.root.add(object);
    const ahead = this.site.kit.view.value + Math.PI;
    const from = new Vector3(player.x + Math.sin(ahead) * SKY.away - land.x, SKY.up, player.z + Math.cos(ahead) * SKY.away - land.z);
    this.star = { id, object, land, from, age: 0, kept };
    // Pendant la chute, le faisceau est sa traînée.
    this.beam.quaternion.setFromUnitVectors(UP, from.clone().normalize());
    this.beam.visible = true;
    this.launched = true;
    this.site.effects.onRocket?.('star');
    return true;
  }

  /** Au hasard dans toute la ville ; jamais au-delà du pont, sur l'île des dossiers classés. */
  private landing(player: Point): Vector3 | null {
    const { site } = this;
    const { town } = site.layout;
    for (let attempt = 0; attempt < 200; attempt++) {
      const [x, z] = [town.west + Math.random() * (town.east - town.west), town.north + Math.random() * (town.south - town.north)];
      if (Math.hypot(x - player.x, z - player.z) < APART) continue;
      const floor = site.ground(x, z);
      if (floor > WATER_LEVEL + 0.6 && site.vacant(x, z) && site.colliders.free(x, floor, z, 1)) return new Vector3(x, floor, z);
    }
    return null;
  }

  private dropStar(): void {
    const { star } = this;
    if (!star) return;
    this.star = null;
    this.beam.visible = false;
    this.site.root.remove(star.object);
    this.site.setPassing(`offer-${star.id}`, null);
    this.site.effects.sparkle(star.land.x, star.land.y + 0.8, star.land.z, GOLD);
  }

  /** Vrai une seule fois, quand une étoile commence à tomber. */
  takeLaunch(): boolean {
    const { launched } = this;
    this.launched = false;
    return launched;
  }

  /** Vrai une seule fois, quand une étoile vient de toucher le sol. */
  takeLanding(): boolean {
    const { landed } = this;
    this.landed = false;
    return landed;
  }

  private watchSky(dt: number, player: Point): void {
    const dark = this.site.kit.night.value;
    if (!this.night && dark > DARK) {
      this.night = true;
      this.wait = 6 + Math.random() * 10;
    } else if (this.night && dark < DAWN) {
      this.night = false;
      this.wait = null;
      if (this.star && !this.star.kept) this.dropStar();
    }
    if (this.wait === null) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    // Aucune offre à lui confier pour l'instant : elle attend.
    this.wait = this.fall(player) ? null : 8;
  }

  private moveStar(dt: number, time: number, player: Point): void {
    const { star, site: { effects } } = this;
    if (!star) return;
    const flying = star.age < FALL;
    star.age += dt;
    const { position, rotation } = star.object;
    if (star.age < FALL) {
      const left = 1 - star.age / FALL;
      position.copy(star.from).multiplyScalar(left).add(star.land);
      const size = Math.min(SWELL.most, Math.max(1, Math.hypot(position.x - player.x, position.y, position.z - player.z) / SWELL.every));
      star.object.scale.setScalar(size);
      rotation.set(0, 0, star.age * 9);
      this.beam.scale.set(size * 0.3, TAIL, size * 0.3);
      this.beam.position.copy(star.from).setLength((BEAM * TAIL) / 2).add(position);
      this.beam.material.opacity = 0.85;
      effects.comet(position.x, position.y, position.z, GOLD, size * 0.45);
      return;
    }
    if (flying) {
      rotation.set(0, 0, 0);
      star.object.scale.setScalar(1);
      effects.confetti(star.land.x, star.land.y + 0.5, star.land.z, 36);
      this.offer(star.id, 'star', star.land, star.land.y);
      this.beam.position.set(star.land.x, star.land.y + BEAM / 2, star.land.z);
      this.beam.quaternion.identity();
      this.beam.scale.setScalar(1);
      this.landed = true;
    }
    position.set(star.land.x, star.land.y + LOOKS.star.lift + Math.sin(time * 2) * 0.12, star.land.z);
    rotation.y = time * 1.4;
    this.beam.material.opacity = 0.42 + Math.sin(time * 3) * 0.08;
  }

  update(dt: number, time: number, player: Point): void {
    this.watchSky(dt, player);
    this.moveStar(dt, time, player);
    for (const object of this.objects.values()) {
      const { kind, y } = object.userData as { kind: HideoutKind; y: number };
      if (kind === 'scroll') {
        object.position.y = y + Math.sin(time * 2 + object.position.x) * 0.1;
        object.rotation.y = time * 0.7 + object.position.x;
      } else if (kind === 'bottle') object.rotation.z = Math.sin(time * 1.3 + object.position.x) * 0.14;
    }
    if (time < this.twinkleAt) return;
    this.twinkleAt = time + 1.5;
    for (const { position: p } of this.objects.values()) if (Math.hypot(p.x - player.x, p.z - player.z) < TWINKLE) this.site.effects.scent(p.x, p.y + 0.6, p.z, GOLD);
  }
}

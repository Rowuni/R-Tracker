import { Box3, Frustum, Group, Matrix4, Mesh, Vector3, type BufferGeometry, type Camera, type Object3D } from 'three';
import type { Box, Colliders } from '../core/colliders';
import { advance, type Job } from '../core/job';
import { at, type Kit, type KitOptions } from '../core/kit';
import type { Model } from '../core/model';
import type { Point } from '../core/nav';
import { freeze, HIDDEN, NEAR, Pools, type Copy, type Reach } from '../core/pool';
import type { Screen, SeeThrough } from '../core/see-through';
import { floorAt, paintGeometry, type Surfaces } from './surfaces';
import { groundGeometry, type Terrain } from './terrain';

/** Petits bassins où l'on glisse l'hiver. */
const RINKS: ReadonlySet<string> = new Set(['green:lake', 'hub:pool']);
/** Côté d'un secteur, en mètres. */
export const SECTOR = 64;
/** Distance à laquelle le brouillard cache tout : inutile de bâtir plus loin. */
export const HORIZON = 345;
/** Un secteur quitté reste en mémoire un moment : revenir sur ses pas ne le rebâtit pas. */
const KEEP = HORIZON + SECTOR * 1.5;
/** Assez près pour porter une ombre dans l'image. */
const SHADED = 84;
/** Limites de chaque portée, en mètres. */
const [CLOSE, MIDDLE] = [130, 230];

/** Un modèle répété en ville, et ce qu'il change pour le renard. */
export interface Recipe {
  key: string;
  model: Model;
  options: KitOptions;
  shadow?: boolean;
  reach?: Reach;
  /** Ce qui arrête le renard : l'emprise de l'objet, ou une simple colonne (largeur, hauteur). */
  solid?: true | readonly [number, number];
  /** Se couche sous une voiture au lieu de l'arrêter, puis repousse. */
  soft?: boolean;
  /** N'arrête personne, mais s'éparpille quand on passe dedans, puis se reforme. */
  loose?: boolean;
  /** Rayon et hauteur de ce qui peut cacher le renard. */
  hides?: readonly [number, number];
}

export interface Placed extends Point {
  yaw?: number;
  scale?: number;
  y?: number;
  /** Pente du sol sous l'objet, en x puis en z : il s'y couche. */
  slope?: readonly [number, number];
}

/** Couche un objet sur une pente, sans le déformer sur les côtés. */
export function lean(matrix: Matrix4, [sx, sz]: readonly [number, number]): Matrix4 {
  const { elements: e } = matrix;
  for (const column of [0, 4, 8]) e[column + 1] += sx * e[column] + sz * e[column + 2];
  return matrix;
}

export interface Item extends Placed {
  recipe: Recipe;
  /** Appelé quand l'objet apparaît ; rend de quoi défaire. */
  onShow?: () => () => void;
}

/** Un objet posé, que l'on peut encore retirer. */
export interface Standing {
  item: Item;
  copy: Copy;
  boxes: readonly Box[];
  screen: Screen | null;
  undo: (() => void) | null;
}

/** Un buisson écrasé : il reste couché quelques secondes, puis se redresse. */
interface Flat {
  standing: Standing;
  age: number;
  /** Secondes passées au sol. */
  rest: number;
  /** De 0 à 1, une fois qu'il repousse. */
  growth: number;
}

/** Secondes pour s'aplatir, puis pour se redresser ; et hauteur qui reste d'un buisson couché. */
const [FALL, RISE, LOW] = [0.12, 0.75, 0.12];

interface Sector {
  key: number;
  x0: number;
  z0: number;
  bounds: Box3;
  ground: Group;
  geometries: BufferGeometry[];
  standing: Standing[];
  level: number;
}

export interface SectorHooks {
  /** Ce qui pousse tout seul : herbes, arbres, rochers. */
  wild: (x0: number, z0: number) => readonly Item[];
  /** Bâtit le reste du secteur. */
  open: (key: number) => Job;
  close: (key: number) => void;
}

export const sectorAt = (x: number, z: number): number => sectorKey(Math.floor(x / SECTOR), Math.floor(z / SECTOR));
const sectorKey = (i: number, j: number): number => (i + 32_768) * 65_536 + j + 32_768;
const cornerOf = (key: number): [number, number] => [(Math.floor(key / 65_536) - 32_768) * SECTOR, ((key % 65_536) - 32_768) * SECTOR];
const distanceTo = (key: number, { x, z }: Point): number => {
  const [x0, z0] = cornerOf(key);
  return Math.hypot(Math.max(x0 - x, 0, x - x0 - SECTOR), Math.max(z0 - z, 0, z - z0 - SECTOR));
};

/** La ville par carrés : seuls ceux qui entourent le renard existent, les autres attendent sur le plan. */
export class Sectors {
  readonly root = new Group();
  readonly pools = new Pools();
  private readonly kit: Kit;
  private readonly colliders: Colliders;
  private readonly screens: SeeThrough;
  private readonly terrain: Terrain;
  private readonly surfaces: Surfaces;
  private readonly hooks: SectorHooks;
  /** Objets prévus, bâtis ou non. */
  private readonly planned = new Map<number, Item[]>();
  private readonly built = new Map<number, Sector>();
  private readonly levels = new Map<number, number>();
  private readonly flats = new Set<Flat>();
  /** Tas de feuilles debout, prêts à s'envoler. */
  private readonly piles = new Set<Standing>();
  private work: { key: number; job: Job } | null = null;
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();

  constructor(kit: Kit, colliders: Colliders, screens: SeeThrough, terrain: Terrain, surfaces: Surfaces, hooks: SectorHooks) {
    this.kit = kit;
    this.colliders = colliders;
    this.screens = screens;
    this.terrain = terrain;
    this.surfaces = surfaces;
    this.hooks = hooks;
    this.root.matrixAutoUpdate = false;
    this.root.add(this.pools.root);
  }

  /** Inscrit un objet au plan ; il apparaîtra avec son secteur. */
  plan(item: Item): void {
    const key = sectorAt(item.x, item.z);
    const list = this.planned.get(key);
    if (list) list.push(item);
    else this.planned.set(key, [item]);
  }

  uproot(item: Item): void {
    const key = sectorAt(item.x, item.z);
    this.planned.set(key, (this.planned.get(key) ?? []).filter((other) => other !== item));
    const sector = this.built.get(key);
    const index = sector?.standing.findIndex((s) => s.item === item) ?? -1;
    if (!sector || index === -1) return;
    this.lift(sector.standing[index]);
    sector.standing.splice(index, 1);
  }

  /** Pose tout de suite un objet inscrit au plan, si son secteur est déjà bâti. */
  settle(item: Item): void {
    const key = sectorAt(item.x, item.z);
    this.built.get(key)?.standing.push(this.stand(key, item));
  }

  /** Vrai quand tout ce qui se voit à cette distance est en place. */
  ready(p: Point, reach: number): boolean {
    return this.missing(p, reach).length === 0;
  }

  private missing(p: Point, reach: number): number[] {
    const found: [number, number][] = [];
    for (let i = Math.floor((p.x - reach) / SECTOR); i <= Math.floor((p.x + reach) / SECTOR); i++) {
      for (let j = Math.floor((p.z - reach) / SECTOR); j <= Math.floor((p.z + reach) / SECTOR); j++) {
        const key = sectorKey(i, j);
        const distance = distanceTo(key, p);
        if (distance <= reach && (!this.built.has(key) || this.work?.key === key)) found.push([distance, key]);
      }
    }
    return found.sort((a, b) => a[0] - b[0]).map(([, key]) => key);
  }

  /** Bâtit tout ce qui entoure ce point, du plus proche au plus lointain. */
  *around(p: Point, reach: number, onProgress: (done: number) => void = () => undefined): Job {
    const keys = this.missing(p, reach);
    for (const [i, key] of keys.entries()) {
      if (this.work) yield* this.work.job;
      this.work = null;
      if (!this.built.has(key)) yield* this.build(key);
      onProgress((i + 1) / keys.length);
      yield;
    }
  }

  /** À chaque image : continue les travaux devant le renard, et oublie ce qui est loin derrière. */
  stream(p: Point, budget: number): void {
    // Au loin, rien ne presse : le chantier prend moins de temps sur chaque image.
    const calm = this.work !== null && distanceTo(this.work.key, p) > HORIZON * 0.75;
    const until = performance.now() + (calm ? budget * 0.6 : budget);
    for (;;) {
      const left = until - performance.now();
      if (left <= 0) return;
      if (!this.work) {
        const [key] = this.missing(p, HORIZON);
        if (key === undefined) break;
        this.work = { key, job: this.build(key) };
      }
      if (!advance(this.work.job, left)) return;
      this.work = null;
    }
    for (const key of this.built.keys()) if (distanceTo(key, p) > KEEP) this.demolish(key);
  }

  private *build(key: number): Job {
    const [x0, z0] = cornerOf(key);
    const sector: Sector = {
      key, x0, z0, bounds: new Box3(new Vector3(x0 - 4, -5, z0 - 4), new Vector3(x0 + SECTOR + 4, 60, z0 + SECTOR + 4)), ground: new Group(), geometries: [], standing: [], level: HIDDEN,
    };
    freeze(sector.ground);
    sector.ground.visible = false;
    this.built.set(key, sector);
    this.root.add(sector.ground);
    if (this.dry(x0, z0)) {
      yield* this.pave(sector);
      const items = [...(this.planned.get(key) ?? []), ...this.hooks.wild(x0, z0)];
      for (const [i, item] of items.entries()) {
        sector.standing.push(this.stand(key, item));
        if (i % 12 === 11) yield;
      }
    } else for (const item of this.planned.get(key) ?? []) sector.standing.push(this.stand(key, item));
    yield* this.hooks.open(key);
  }

  /** Faux en pleine mer : il n'y a rien à dessiner sous l'eau. */
  private dry(x0: number, z0: number): boolean {
    return this.terrain.islands.some(({ cx, cz, hx, hz }) => x0 < cx + hx + 18 && x0 + SECTOR > cx - hx - 18 && z0 < cz + hz + 18 && z0 + SECTOR > cz - hz - 18);
  }

  private *pave({ x0, z0, ground, geometries }: Sector): Job {
    const covered = new Uint8Array(SECTOR * SECTOR);
    const { relief } = this.terrain;
    const paving = yield* this.surfaces.pave(x0, z0, SECTOR, relief, covered);
    const lay = (geometry: BufferGeometry, options: KitOptions, cast: boolean) => {
      geometries.push(geometry);
      if (geometry.getAttribute('position').count === 0) return;
      const mesh = new Mesh(geometry, this.kit.material(options));
      mesh.receiveShadow = true;
      mesh.castShadow = cast;
      mesh.matrixAutoUpdate = false;
      ground.add(mesh);
    };
    lay(yield* groundGeometry(this.terrain, x0, z0, SECTOR, covered), { voxel: 1, sheltered: true }, true);
    yield;
    if (!paving) return;
    lay(paving, { voxel: 0.5, sheltered: true }, false);
    lay(paintGeometry(this.surfaces.markings(x0, z0, SECTOR), relief), { voxel: 0.5, motion: 'flat', sheltered: true }, false);
    yield;
  }

  /** Pose un objet : son dessin, ses obstacles, et ce qu'il cache. */
  stand(sector: number, item: Item): Standing {
    const { recipe: { key, model, options, shadow = true, reach = 4, hides }, x, z, y = 0, yaw = 0, scale = 1, slope } = item;
    const matrix = slope ? lean(at(x, y, z, yaw, scale), slope) : at(x, y, z, yaw, scale);
    const copy = this.pools.add(key, sector, matrix, reach, () => this.kit.piece(model, options, key, shadow));
    let screen: Screen | null = null;
    if (hides) {
      const [radius, height] = [hides[0] * scale, hides[1] * scale];
      screen = this.screens.add({ x, z, hx: radius, hz: radius, bottom: y + height * 0.25, top: y + height, show: this.fading([copy], () => {
        const twin = this.kit.object(model, options, key);
        twin.applyMatrix4(matrix);
        return twin;
      }) });
    }
    const standing: Standing = { item, copy, boxes: [], screen, undo: item.onShow?.() ?? null };
    this.block(standing);
    if (item.recipe.loose) this.piles.add(standing);
    return standing;
  }

  private block(standing: Standing): void {
    const { recipe: { key, model, options, solid, soft }, x, z, y = 0, yaw = 0, scale = 1 } = standing.item;
    standing.boxes = solid === true
      ? this.colliders.addFootings(this.kit.footings(model, options, key), x, z, yaw, scale, y)
      : solid ? [this.colliders.add(x, z, solid[0] * scale, solid[0] * scale, y + solid[1])] : [];
    if (RINKS.has(key) && this.kit.dress.snow > 0) for (const box of standing.boxes) box.ice = true;
    if (soft) for (const box of standing.boxes) box.crush = () => this.flatten(standing);
  }

  /** Couche un buisson : il n'arrête plus personne tant qu'il n'a pas repoussé. Faux s'il l'était déjà. */
  private flatten(standing: Standing): boolean {
    if (standing.boxes.length === 0) return false;
    standing.boxes.forEach((box) => this.colliders.remove(box));
    standing.boxes = [];
    this.lay(standing);
    return true;
  }

  private lay(standing: Standing): void {
    this.flats.add({ standing, age: 0, rest: 5 + Math.random() * 5, growth: 0 });
  }

  /** Éparpille les tas de feuilles à portée ; rend où ils étaient. */
  scatter(x: number, z: number, radius: number): Item[] {
    const hit = [...this.piles].filter(({ item }) => Math.hypot(item.x - x, item.z - z) < radius);
    hit.forEach((standing) => {
      this.piles.delete(standing);
      this.lay(standing);
    });
    return hit.map(({ item }) => item);
  }

  /** Redresse les buissons couchés ; `clear` : personne n'est dessus. */
  regrow(dt: number, clear: (x: number, z: number) => boolean): void {
    for (const flat of this.flats) {
      const { standing } = flat;
      const { x, z, y = 0, yaw = 0, scale = 1 } = standing.item;
      const before = flat.age;
      flat.age += dt;
      let height: number;
      if (before < FALL) height = 1 - (1 - LOW) * Math.min(1, flat.age / FALL);
      else if (flat.growth === 0 && (flat.age < flat.rest || !clear(x, z) || !this.colliders.free(x, y, z, 0.2))) continue;
      else {
        flat.growth = Math.min(1, flat.growth + dt / RISE);
        // Il dépasse un peu sa taille, puis s'y pose.
        height = LOW + (1 - LOW) * (1 - Math.cos(flat.growth * Math.PI * 2.5) * (1 - flat.growth) ** 2);
      }
      const wide = 1 + Math.max(0, 1 - height) * 0.3;
      // Planté dans la terre, sous les pavés ou l'herbe : couché, il remonte à leur surface.
      const base = y + Math.max(0, floorAt(this.surfaces, this.terrain, x, z) - y) * Math.min(1, Math.max(0, 1 - height) / (1 - LOW));
      this.pools.move(standing.copy, at(x, base, z, yaw, scale).multiply(this.matrix.makeScale(wide, height, wide)));
      if (flat.growth < 1) continue;
      this.flats.delete(flat);
      this.block(standing);
      if (standing.item.recipe.loose) this.piles.add(standing);
    }
  }

  /** Un exemplaire fait partie d'un dessin commun : pour l'effacer, un double isolé prend sa place. */
  fading(copies: readonly Copy[], twin: () => Object3D): Screen['show'] {
    let alone: Object3D | null = null;
    return (opacity, order) => {
      if (opacity >= 1) {
        if (!alone) return;
        this.kit.fade(alone, 1);
        this.root.remove(alone);
        alone = null;
        copies.forEach((copy) => this.pools.show(copy, true));
        return;
      }
      if (!alone) {
        alone = twin();
        this.root.add(alone);
        copies.forEach((copy) => this.pools.show(copy, false));
      }
      this.kit.fade(alone, opacity, order);
    };
  }

  lift(standing: Standing): void {
    const { copy, boxes, screen, undo } = standing;
    this.piles.delete(standing);
    for (const flat of this.flats) if (flat.standing === standing) this.flats.delete(flat);
    if (screen) this.screens.remove(screen);
    boxes.forEach((box) => this.colliders.remove(box));
    this.pools.show(copy, false);
    undo?.();
  }

  private demolish(key: number): void {
    const sector = this.built.get(key);
    if (!sector) return;
    if (this.work?.key === key) this.work = null;
    this.hooks.close(key);
    sector.standing.forEach((standing) => this.lift(standing));
    this.pools.remove(key);
    this.root.remove(sector.ground);
    sector.geometries.forEach((geometry) => geometry.dispose());
    this.built.delete(key);
    this.levels.delete(key);
  }

  /** Choisit ce qui se dessine d'après la caméra ; `all` : tout, pour préparer la carte graphique. */
  frame(camera: Camera, player: Point, all = false): void {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const changed: number[] = [];
    for (const sector of this.built.values()) {
      const distance = distanceTo(sector.key, player);
      const level = distance < SHADED ? NEAR : !all && (distance > HORIZON || !this.frustum.intersectsBox(sector.bounds)) ? HIDDEN : distance < CLOSE ? 2 : distance < MIDDLE ? 3 : 4;
      if (level === sector.level) continue;
      sector.level = level;
      sector.ground.visible = level !== HIDDEN;
      this.levels.set(sector.key, level);
      changed.push(sector.key);
    }
    this.pools.compose(this.levels, changed);
  }

  dispose(): void {
    [...this.built.keys()].forEach((key) => this.demolish(key));
    this.pools.dispose();
    this.root.clear();
  }
}


import { CanvasTexture, Group, MeshBasicMaterial, type BufferGeometry } from 'three';
import { Colliders } from '../../core/colliders';
import type { Effects } from '../../core/effects';
import type { Kit, KitOptions } from '../../core/kit';
import { hash, type Model } from '../../core/model';
import { SeeThrough } from '../../core/see-through';
import { stopsOf, type BusStop } from '../buses';
import { DECKS, ESPLANADE, PARK, POND, QUAYS, RING, ROAD, SERVICE_SITES, SHORE_LINE, WATER_LEVEL, doorstep, within, type Layout, type Lot, type Plan, type Street } from '../layout';
import { PROP } from '../recipes';
import { Sectors, sectorAt, type Placed, type Recipe, type SectorHooks } from '../sectors';
import { GRASS, Surfaces, floorAt } from '../surfaces';
import type { Terrain } from '../terrain';
import type { Spot } from '../zone';
import { Taken } from './taken';

export const BUILDING: KitOptions = { voxel: 0.25 };
/** Les lieux publics gardent le détail de leur façade : perron, colonnes et auvent. */
export const LANDMARK: KitOptions = { voxel: 0.25, precise: true };

interface ScatterOptions extends KitOptions, Pick<Recipe, 'shadow' | 'solid' | 'hides' | 'reach'> {}

interface SiteOptions {
  kit: Kit;
  layout: Layout;
  terrain: Terrain;
  effects: Effects;
  /** Le jour réel : il décide des cachettes et des voitures rares. */
  day: string;
  /** Le pont mène à l'autre île. */
  open: boolean;
}

/** Vrai si ce point est sur l'emprise d'un bâtiment, à `margin` mètres près. */
function onLot({ x: lx, z: lz, yaw }: Lot, x: number, z: number, margin: number): boolean {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const [across, inward] = [(x - lx) * cos - (z - lz) * sin, -(x - lx) * sin - (z - lz) * cos];
  return Math.abs(across) < 6 + margin && inward > -1.2 - margin && inward < 9.4 + margin;
}

/** Vrai si un bâtiment public est à moins de `reach` mètres. */
const nearService = (x: number, z: number, reach: number): boolean => SERVICE_SITES.some((s) => {
  const middle = doorstep(s.x, s.z, s.yaw, -4);
  return Math.abs(x - middle.x) < reach && Math.abs(z - middle.z) < reach;
});

/** Le chantier de la ville : le sol, les obstacles, et de quoi y poser des objets. */
export class Site {
  readonly root = new Group();
  readonly colliders = new Colliders();
  readonly layout: Layout;
  readonly sectors: Sectors;
  /** Ce qui s'efface entre la caméra et le renard. */
  readonly screens = new SeeThrough();
  readonly terrain: Terrain;
  readonly surfaces: Surfaces;
  readonly kit: Kit;
  readonly effects: Effects;
  /** Change dès qu'un obstacle apparaît ou disparaît près de quelqu'un. */
  version = 0;
  readonly lotsBySector = new Map<number, Lot[]>();
  readonly lotsByIndex: ReadonlyMap<number, Lot>;
  /** Endroits où agir : ceux de toujours, puis ceux des secteurs bâtis. */
  readonly fixedSpots: Spot[] = [];
  private readonly passing = new Map<string, Spot>();
  private listed: Spot[] | null = null;
  readonly owned: (BufferGeometry | CanvasTexture | MeshBasicMaterial)[] = [];
  readonly taken = new Taken();
  readonly day: string;
  /** Le pont mène à l'autre île ; faux tant qu'aucun dossier n'est classé. */
  open: boolean;
  readonly stops: readonly BusStop[];

  constructor({ kit, layout, terrain, effects, day, open }: SiteOptions, hooks: SectorHooks) {
    this.kit = kit;
    this.layout = layout;
    this.terrain = terrain;
    this.effects = effects;
    this.day = day;
    this.open = open;
    this.surfaces = new Surfaces(layout);
    this.stops = stopsOf(layout);
    this.sectors = new Sectors(kit, this.colliders, this.screens, terrain, this.surfaces, hooks);
    this.root.matrixAutoUpdate = false;
    this.root.add(this.sectors.root);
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

  addSpot(spot: Spot): void {
    this.fixedSpots.push(spot);
    this.listed = null;
  }

  setPassing(id: string, spot: Spot | null): void {
    if (spot) this.passing.set(id, spot);
    else this.passing.delete(id);
    this.listed = null;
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

  planAt(x: number): Plan {
    return x < this.layout.bridge.x ? this.layout.far : this.layout.near;
  }

  get plans(): readonly Plan[] {
    return [this.layout.near, this.layout.far];
  }

  /** Objet à part, qui bouge ou s'efface. */
  put(model: Model, x: number, z: number, yaw = 0, options: KitOptions = PROP, key?: string, y = 0): Group {
    const object = this.kit.object(model, options, key);
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    this.root.add(object);
    return object;
  }

  /** Objet unique qui arrête le renard, là où sont ses cubes. */
  solid(model: Model, key: string, x: number, z: number, yaw = 0, options: KitOptions = PROP, y = 0): Group {
    this.colliders.addFootings(this.kit.footings(model, options, key), x, z, yaw, 1, y);
    return this.fixed(model, key, x, z, yaw, options, y);
  }

  /** Objet unique qui ne bougera plus. */
  fixed(model: Model, key: string, x: number, z: number, yaw: number, options: KitOptions, y = 0): Group {
    const object = this.put(model, x, z, yaw, options, key, y);
    object.updateMatrix();
    object.matrixAutoUpdate = false;
    return object;
  }

  /** Beaucoup d'exemplaires du même objet, inscrits au plan. */
  scatter(model: Model, key: string, places: readonly Placed[], { shadow, solid, hides, reach, ...options }: ScatterOptions = PROP): void {
    const recipe: Recipe = { key, model, options, shadow, solid, hides, reach };
    this.sow(recipe, places);
  }

  sow(recipe: Recipe, places: readonly Placed[]): void {
    for (const place of places) this.sectors.plan({ ...place, recipe });
  }

  /** Hauteur du sol si tout ce rectangle est à plat et au sec, sinon null. */
  level(x: number, z: number, hx: number, hz: number): number | null {
    const h = this.height(x, z);
    if (h < WATER_LEVEL + 0.3) return null;
    for (let dx = -hx; dx <= hx; dx += hx / 2) for (let dz = -hz; dz <= hz; dz += hz / 2) if (this.height(x + dx, z + dz) !== h) return null;
    return h;
  }

  /** Les tas de feuilles s'envolent quand on court dedans ; vrai s'il y en avait un. */
  stir(x: number, z: number, radius: number): boolean {
    const piles = this.sectors.scatter(x, z, radius);
    for (const pile of piles) this.effects.leaves(pile.x, (pile.y ?? 0) + 0.3, pile.z);
    return piles.length > 0;
  }

  /** Une seule essence par pâté de maisons : verts ou cerisiers en ville, bouleaux d'automne ou sapins sur l'île d'en face. */
  grove(x: number, z: number): number {
    // De la place à la mer, que des cerisiers.
    if (Math.abs(x) < RING && z > -RING - ROAD && z < SHORE_LINE) return 2;
    const distant = x < this.layout.bridge.x;
    const block = this.planAt(x).blockAt(x, z);
    const draw = hash((block?.rank ?? -1) * 3.7, distant ? 5 : 1, 4);
    return distant ? (draw < 0.4 ? 1 : 3) : draw < 0.62 ? 0 : 2;
  }

  /** Portes d'un côté d'une rue, en mètres depuis son début. */
  doorsOf(street: Street, side: 1 | -1): number[] {
    return street.lots.flatMap((index) => {
      const lot = this.lotsByIndex.get(index)!;
      return lot.side === side ? [lot.at] : [];
    });
  }

  /** Pente du sol, en x puis en z : une voiture ou un halo s'y couche. */
  slopeAt(x: number, z: number): readonly [number, number] {
    const { terrain } = this;
    return [(terrain.relief(x + 1, z) - terrain.relief(x - 1, z)) / 2, (terrain.relief(x, z + 1) - terrain.relief(x, z - 1)) / 2];
  }

  /** Vrai si rien n'est construit ici : on peut y planter un arbre. */
  free(x: number, z: number, margin: number): boolean {
    const { surfaces, terrain, layout: { bridge, town, camp } } = this;
    if (surfaces.at(x, z, margin) !== GRASS || terrain.lake(x, z) > -1.2 - margin) return false;
    if ([...QUAYS, ...DECKS, bridge, ESPLANADE].some((r) => within(r, x, z, margin))) return false;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 + margin) return false;
    // La plage, le camp et l'entrée du parc.
    if (z > SHORE_LINE - 1 && x < 0 && x > town.west) return false;
    if (within(camp, x, z) || (Math.abs(x - PARK.x) < 4 && z < 34 && z > 25)) return false;
    return !this.taken.hits(x, z, margin) && !nearService(x, z, 9 + margin) && !this.onAnyLot(x, z, margin + 0.5);
  }

  /** Vrai si l'on peut se tenir là : ni bâtiment, ni eau. */
  vacant(x: number, z: number): boolean {
    if (this.terrain.height(x, z) < -0.2 || Math.hypot(x, z) < 5) return false;
    return !this.taken.hits(x, z, 0.5) && !nearService(x, z, 10) && !this.onAnyLot(x, z, 1.5);
  }

  private onAnyLot(x: number, z: number, margin: number): boolean {
    const keys = new Set([-12, 12].flatMap((dx) => [-12, 12].map((dz) => sectorAt(x + dx, z + dz))));
    return [...keys].some((key) => this.lotsBySector.get(key)?.some((lot) => onLot(lot, x, z, margin)));
  }

  /** Rend à la carte graphique ce qui n'appartient à aucun secteur. */
  dispose(): void {
    this.sectors.dispose();
    this.owned.forEach((resource) => resource.dispose());
    this.root.clear();
  }
}

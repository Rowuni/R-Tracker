import { DirectionalLight, Group, HemisphereLight } from 'three';
import { type Company } from '../companies';
import { Actor } from '../core/actor';
import { iconModel, iconOffset, iconOn, type IconId } from '../core/bitmap';
import { Colliders } from '../core/colliders';
import type { Kit } from '../core/kit';
import type { Industry } from '../industries';
import { box, hash, mix, pick, seedOf, type Model } from '../core/model';
import { NavGrid, type Point } from '../core/nav';
import type { Surface } from '../core/shot';
import { critter, type Species } from '../models/characters';
import { INTERIORS } from '../models/industry-interiors';
import { PAW_MUG } from '../models/mochi';
import type { ServiceId } from '../models/buildings';
import {
  AI_CONSOLE, AI_SCREEN, BED, COFFEE, COUNTER, DOORMAT, DOSSIER, DUST, FRIDGE, LETTERS, PAD, PARCELS, PLANT, PLANT_LAMP, RUG, SCREEN, SHELF, SOFA, STOOL, TABLE, TERMINAL, TERMINAL_SCREEN, WARDROBE, WITHERED, WORKBENCH,
  board, chalkboard, cobweb, computer, counter, folderDesk, funnel, notes, pegboard, type Column,
} from '../models/furniture';
import { SLOT, showcase, slotOf, type Trophy } from '../models/showcase';
import { nameplate, type Nameplate } from './signs';
import type { Action, NpcId, PanelId, RouteUse, Spot, Zone } from './zone';

const VOXEL = { voxel: 0.0625 };
const WALL_HEIGHT = 3.75;

/** Bureaux affichés dans une entreprise ; les autres candidatures se lisent à l'accueil. */
const MAX_DESKS = 9;

const HOSTS: Readonly<Record<ServiceId, Species>> = { home: 'rabbit', center: 'owl', hall: 'turtle', post: 'pigeon', cafe: 'mochi', workshop: 'beaver' };
const RECEPTION: readonly Species[] = ['cat', 'bear', 'panda', 'rabbit', 'penguin', 'frog'];

/** Ce que les murs montrent du suivi. */
export interface RoomData {
  columns: readonly Column[];
  triage: number;
  /** Candidatures prêtes, à envoyer. */
  ready: number;
  reminders: number;
  /** Envoyées, réponses, entretiens, propositions, acceptées. */
  funnel: readonly number[];
  trophies: readonly Trophy[];
  colorOf: (id: string) => number;
}

type Rect = Pick<Surface, 'width' | 'height'>;
const BOARD: Rect = { width: 4, height: 2.5 };
const SMALL_BOARD: Rect = { width: 3.36, height: 2.1 };

interface Wall {
  /** Mur, et tout ce qui y est accroché ou adossé. */
  group: Group;
  /** Vers l'extérieur. */
  nx: number;
  nz: number;
  opacity: number;
  hidden: boolean;
}
/** Un mur s'efface quand la caméra passe derrière lui ; l'écart évite qu'il clignote à la limite. */
const [HIDE, SHOW] = [0.38, 0.28];
/** Un meuble aussi près d'un mur disparaît avec lui. */
const AGAINST = 1.05;

/** Intérieur d'un bâtiment : quatre murs qui s'effacent selon la vue, des postes et un hôte. */
export class Room implements Zone {
  readonly root = new Group();
  readonly colliders = new Colliders();
  readonly spots: Spot[] = [];
  readonly width: number;
  readonly depth: number;
  private readonly kit: Kit;
  private readonly data: RoomData;
  /** Bureau de chaque candidature. */
  readonly desks = new Map<string, Point>();
  private readonly walls: Readonly<Record<'north' | 'south' | 'west' | 'east', Wall>>;
  private opened = false;
  private nav: NavGrid | null = null;
  private frame: { object: Group; back: number; x: number } | null = null;
  private readonly pads: Group[] = [];
  private readonly emblems: Group[] = [];
  private readonly hosts: Actor[] = [];
  /** Grains de poussière en suspension. */
  private readonly motes: Group[] = [];
  private readonly plates: Nameplate[] = [];
  private readonly sun = new DirectionalLight(0xfff0d8, 2.1);

  constructor(kit: Kit, place: { service: ServiceId } | { company: Company }, data: RoomData) {
    this.kit = kit;
    this.data = data;
    if ('service' in place) {
      [this.width, this.depth] = { home: [14, 9], center: [16, 10], hall: [15, 9], post: [13, 9], cafe: [13, 9], workshop: [12, 8] }[place.service];
    } else {
      const desks = Math.min(place.company.applications.length, MAX_DESKS);
      this.width = desks <= 1 ? 11 : 13;
      this.depth = 6.5 + Math.max(1, Math.ceil(desks / 3)) * 3;
    }
    const wall = (nx: number, nz: number): Wall => ({ group: new Group(), nx, nz, opacity: 1, hidden: false });
    this.walls = { north: wall(0, -1), south: wall(0, 1), west: wall(-1, 0), east: wall(1, 0) };
    this.root.add(...Object.values(this.walls).map((w) => w.group));
    this.root.add(new HemisphereLight(0xfff8ec, 0xb59a7a, 1.9));
    this.sun.position.set(-7, 13, 9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -13;
    camera.right = camera.top = 13;
    camera.far = 40;
    this.root.add(this.sun, this.sun.target);
    if ('service' in place) this[place.service]();
    else this.company(place.company);
    this.exit();
  }

  height(): number {
    return 0;
  }

  get entrance(): { x: number; z: number } {
    return { x: 0, z: this.depth / 2 - 1.7 };
  }

  private shell(floor: number, wall: number, trim: number, style: 'planks' | 'tiles' = 'planks'): void {
    const { width: w, depth: d } = this;
    this.root.add(this.kit.object([
      ...(style === 'planks'
        ? Array.from({ length: Math.ceil(w) }, (_, i) => box(-w / 2 + i + 0.5, -0.25, 0, 1, 0.25, d, mix(floor, 0x3a2a1c, hash(i, 4) * 0.13)))
        : Array.from({ length: Math.ceil(w) * Math.ceil(d) }, (_, i) => {
          const x = i % Math.ceil(w);
          const z = Math.floor(i / Math.ceil(w));
          return box(-w / 2 + x + 0.5, -0.25, -d / 2 + z + 0.5, 1, 0.25, 1, (x + z) % 2 ? floor : mix(floor, 0xffffff, 0.35));
        })),
    ], { voxel: 0.25 }));
    const mount = (side: Wall, model: Model) => side.group.add(this.kit.object(model, { voxel: 0.125 }));
    const { north, south, west, east } = this.walls;
    mount(north, [
      box(0, -0.25, -d / 2 - 0.125, w + 0.5, WALL_HEIGHT + 0.25, 0.25, wall), box(0, 0, -d / 2 + 0.06, w, 0.25, 0.125, trim), box(0, WALL_HEIGHT, -d / 2 - 0.125, w + 0.75, 0.125, 0.5, trim),
    ]);
    // Le mur d'entrée : la porte entre deux fenêtres
    const front = d / 2 + 0.125;
    mount(south, [
      box(0, -0.25, front, w + 0.5, WALL_HEIGHT + 0.25, 0.25, wall), box(0, 0, d / 2 - 0.06, w, 0.25, 0.125, trim), box(0, WALL_HEIGHT, front, w + 0.75, 0.125, 0.5, trim),
      box(0, 0, front, 2.5, 3, 0.5, trim), box(0, 0, front, 2, 2.75, 0.75, mix(trim, 0x2b3347, 0.35)), box(0, 1.5, front, 1.25, 0.875, 1, 0xcdeaf5, { glow: 'light' }),
      ...[-1, 1].flatMap((s) => [box(s * (w / 4 + 0.75), 1, front, 2.25, 1.75, 0.5, 0xffffff), box(s * (w / 4 + 0.75), 1.25, front, 1.75, 1.25, 0.75, 0xcdeaf5, { glow: 'light' })]),
    ]);
    for (const [side, s] of [[west, -1], [east, 1]] as const) {
      mount(side, [
        box(s * (w / 2 + 0.125), -0.25, 0, 0.25, WALL_HEIGHT + 0.25, d, mix(wall, 0x000000, 0.05)), box(s * (w / 2 - 0.06), 0, 0, 0.125, 0.25, d, trim), box(s * (w / 2 + 0.125), WALL_HEIGHT, 0, 0.5, 0.125, d, trim),
      ]);
    }
    this.colliders.add(0, -d / 2 - 0.5, w + 2, 1, 9);
    this.colliders.add(0, d / 2 + 0.5, w + 2, 1, 9);
    this.colliders.add(-w / 2 - 0.5, 0, 1, d + 2, 9);
    this.colliders.add(w / 2 + 0.5, 0, 1, d + 2, 9);
  }

  /** Efface les murs situés entre la caméra et la pièce, et rend les autres. */
  openTo(yaw: number, dt: number): void {
    const [cx, cz] = [Math.sin(yaw), Math.cos(yaw)];
    for (const wall of Object.values(this.walls)) {
      const facing = wall.nx * cx + wall.nz * cz;
      wall.hidden = facing > (wall.hidden ? SHOW : HIDE);
      const wanted = wall.hidden ? 0 : 1;
      if (wall.opacity === wanted) continue;
      const next = this.opened ? wall.opacity + Math.sign(wanted - wall.opacity) * Math.min(Math.abs(wanted - wall.opacity), dt * 4.5) : wanted;
      wall.opacity = next;
      wall.group.visible = next > 0;
      this.kit.fade(wall.group, Math.max(next, 0.01));
    }
    this.opened = true;
  }

  /** À quoi rattacher un objet : au mur qu'il touche, sinon à la pièce. */
  private holder(x: number, z: number): Group {
    const { width: w, depth: d } = this;
    const { north, west, east } = this.walls;
    if (z < -d / 2 + AGAINST) return north.group;
    if (x < -w / 2 + AGAINST) return west.group;
    return x > w / 2 - AGAINST ? east.group : this.root;
  }

  leg(_from: Point, to: Point): Point {
    return to;
  }

  route(from: Point, to: Point, _budget?: number, _use?: RouteUse): Point[] | null {
    const { width, depth, colliders } = this;
    this.nav ??= new NavGrid({ west: -width / 2, north: -depth / 2, width, depth, cell: 0.25, cost: (x, z) => (colliders.free(x, 0, z, 0.5) ? 1 : Infinity) });
    return this.nav.path(from, to);
  }

  private put(model: Model, x: number, z: number, yaw = 0, y = 0, holder = this.holder(x, z)): Group {
    const object = this.kit.object(model, VOXEL);
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    holder.add(object);
    return object;
  }

  private solid(model: Model, x: number, z: number, w: number, d: number, top = 2, yaw = 0): Group {
    this.colliders.add(x, z, w, d, top);
    return this.put(model, x, z, yaw);
  }

  /** Un poste où agir : des coins lumineux au sol et une icône qui flotte, sans rien écrire. */
  private station(panel: PanelId, x: number, z: number, surface: Surface, icon: IconId | null = null): void {
    const top = surface.y + surface.height / 2;
    this.spots.push({ id: `panel-${panel}-${this.spots.length}`, x, z, radius: 1.9, action: { type: 'panel', panel }, marker: top + (icon ? 1 : 0.35), surface });
    this.pad(x, z);
    if (!icon) return;
    const emblem = this.kit.object(iconModel(icon, 0.0625, { depth: 2 }), VOXEL, `icon:${icon}`);
    const shift = iconOffset(icon, 0.0625);
    emblem.position.set(surface.x + Math.cos(surface.yaw) * shift, top + 0.22, surface.z - Math.sin(surface.yaw) * shift);
    emblem.rotation.y = surface.yaw;
    this.emblems.push(emblem);
    this.holder(surface.x, surface.z).add(emblem);
  }

  private pad(x: number, z: number): void {
    this.pads.push(this.put(PAD, x, z, 0, 0.02, this.root));
  }

  /** Surface d'un tableau accroché au mur du fond, son bas à `y`. */
  private onWall(x: number, { width, height }: Rect, y = 1, z = -this.depth / 2 + 0.1): Surface {
    return { x, y: y + height / 2, z: z + 0.32, width, height, yaw: 0 };
  }

  private on(model: { width: number; height: number; y: number; z: number }, x: number, z: number): Surface {
    return { x, y: model.y, z: z + model.z + 0.06, width: model.width, height: model.height, yaw: 0 };
  }

  /** Debout derrière son comptoir, les pattes au sol. `industry` : sa tenue de travail. */
  private host(species: Species, x: number, z: number, action: Action, reach = 2.2, industry: Industry | null = null): void {
    const actor = new Actor(this.kit, critter(species, industry), industry ? `${species}:${industry}` : species, this.hosts.length);
    actor.root.position.set(x, 0, z);
    this.root.add(actor.root);
    this.hosts.push(actor);
    this.colliders.add(x, z, 0.7, 0.7, 1.5);
    this.spots.push({ id: `host-${this.hosts.length}`, x, z: z + 0.6, radius: reach, action, marker: 1.9, face: { x, y: 1, z } });
  }

  private talk(service: ServiceId, x: number, z: number, reach?: number): void {
    this.host(HOSTS[service], x, z, { type: 'talk', npc: service satisfies NpcId }, reach);
  }

  private exit(): void {
    const z = this.depth / 2 - 0.75;
    this.put(DOORMAT, 0, z, 0, 0, this.root);
    this.spots.push({ id: 'exit', x: 0, z, radius: 1.15, action: { type: 'leave' } });
  }

  private home(): void {
    this.shell(0xc99a62, 0xf7e3c4, 0xffffff);
    const back = -this.depth / 2;
    this.put(board(this.data.columns, BOARD.width, BOARD.height), -2, back + 0.1);
    this.station('pipeline', -2, back + 1.4, this.onWall(-2, BOARD));
    this.solid(computer(0xbfe6ff), 2.5, back + 0.8, 2.2, 1.1, 1.2);
    this.station('list', 2.5, back + 2, this.on(SCREEN, 2.5, back + 0.8), 'list');
    this.solid(WARDROBE, 5.6, back + 0.5, 1.9, 0.9, 2.7);
    this.spots.push({ id: 'panel-wardrobe', x: 5.6, z: back + 1.7, radius: 1.6, action: { type: 'panel', panel: 'wardrobe' }, marker: 3.7 });
    this.pad(5.6, back + 1.7);
    this.solid(BED, -5.7, back + 1.8, 2, 3, 0.8);
    this.spots.push({ id: 'bed', x: -4.5, z: back + 2.4, radius: 1.1, action: { type: 'sleep' }, marker: 1.7 });
    this.solid(SOFA, 5.9, 1.4, 1.1, 2.7, 0.7, -Math.PI / 2);
    this.put(RUG(0xd9805f, 4.6, 3.2), 0.4, 1);
    this.solid(TABLE, 3.9, 1.4, 1.2, 1.2, 0.9);
    // Tableau de bord, sur le mur de gauche
    const side = -this.width / 2;
    this.put([
      ...notes(0, 0, SMALL_BOARD.width, SMALL_BOARD.height),
      ...iconOn('dashboard', 0.0625, -0.9, 2.2, 0.16),
      ...[0.5, 0.9, 0.7, 1.2].map((h, i) => box(0.35 + i * 0.34, 1.25, 0.12, 0.24, h, 0.08, [0x3b82f6, 0x8b5cf6, 0xf2842b, 0x14b8a6][i])),
      box(-0.95, 1.7, 0.12, 0.9, 0.12, 0.06, 0xffffff), box(-0.95, 1.45, 0.12, 0.7, 0.12, 0.06, 0xffffff),
    ], side + 0.1, 1.4, Math.PI / 2);
    this.station('dashboard', side + 1.5, 1.4, { x: side + 0.42, y: 1 + SMALL_BOARD.height / 2, z: 1.4, yaw: Math.PI / 2, ...SMALL_BOARD });
    this.solid(PLANT, 6.3, 3.5, 0.7, 0.7, 1);
    this.solid(PLANT_LAMP, -3.7, 3.6, 0.4, 0.4, 2);
    this.put(FRIDGE, -6.3, 3.7, Math.PI / 2);
    this.colliders.add(-6.3, 3.7, 0.9, 1.1, 2.2);
  }

  private center(): void {
    this.shell(0xdfe5e4, 0xe6f2ef, 0x2f9e8f, 'tiles');
    const back = -this.depth / 2;
    // À la main : une borne et sa loupe
    this.solid(TERMINAL, -6.1, back + 0.8, 1.6, 1, 2.2);
    this.station('browser', -6.1, back + 2, this.on(TERMINAL_SCREEN, -6.1, back + 0.8), 'browser');
    // Avec une IA : l'automate qui connaît le profil du renard
    this.solid(AI_CONSOLE, -2.6, back + 0.8, 3.2, 1.1, 2.3);
    this.station('assistant', -2.6, back + 2.1, this.on(AI_SCREEN, -2.6, back + 0.8), 'robot');
    this.put(notes(this.data.triage, 0xf5b301, SMALL_BOARD.width, SMALL_BOARD.height), 2.1, back + 0.1);
    this.station('triage', 2.1, back + 1.4, this.onWall(2.1, SMALL_BOARD), 'triage');
    this.put(notes(this.data.ready, 0x2f9e8f, SMALL_BOARD.width, SMALL_BOARD.height), 5.95, back + 0.1);
    this.station('ready', 5.95, back + 1.4, this.onWall(5.95, SMALL_BOARD), 'ready');
    this.solid(counter(3.4, 0x2f9e8f), 4.4, 1.2, 3.4, 1, COUNTER);
    this.talk('center', 4.4, 0.2, 3);
    this.solid(PLANT, -7.1, 3.9, 0.7, 0.7, 1);
    this.solid(PLANT, 7.1, 3.9, 0.7, 0.7, 1);
    // Coin d'attente : le canapé entre deux plantes, tous adossés au mur de la porte
    this.solid(SOFA, -5, 3.9, 2.7, 1.1, 0.7, Math.PI);
    this.solid(PLANT, -2.9, 3.9, 0.7, 0.7, 1);
    this.put(RUG(0x2f9e8f, 4, 3), 0, 1.6);
  }

  /** Entoure un succès dans la vitrine. */
  highlight(id: string | null): void {
    if (!this.frame) return;
    const { object, back, x } = this.frame;
    const slot = id === null ? null : slotOf(id);
    object.visible = slot !== null;
    if (slot) object.position.set(x + slot.x, slot.y, back);
  }

  private hall(): void {
    this.shell(0xa8604a, 0xf3e6cd, 0x7a4b2c);
    const back = -this.depth / 2;
    const x = -4.7;
    const { cabinet, labels } = showcase(this.data.trophies);
    const { width, height, depth } = SLOT.cabinet;
    this.colliders.add(x, back + depth / 2, width, depth, height);
    for (const [model, voxel] of [[cabinet, SLOT.voxel], [labels, SLOT.label]] as const) {
      const object = this.kit.object(model, { voxel });
      object.position.set(x, 0, back + depth / 2);
      this.walls.north.group.add(object);
    }
    const mark = this.kit.object([
      box(0, 0, 0, SLOT.width, 0.05, 0.05, 0xffd166, { glow: 'light' }), box(0, SLOT.height - 0.05, 0, SLOT.width, 0.05, 0.05, 0xffd166, { glow: 'light' }),
      ...[-1, 1].map((s) => box(s * (SLOT.width / 2 - 0.025), 0, 0, 0.05, SLOT.height, 0.05, 0xffd166, { glow: 'light' })),
    ], { voxel: 0.05 });
    mark.visible = false;
    this.walls.north.group.add(mark);
    this.frame = { object: mark, back: back + depth + 0.02, x };
    this.station('trophies', x, back + 1.7, { x, y: height / 2, z: back + depth, width, height, yaw: 0 });
    this.put([
      ...notes(0, 0, BOARD.width, BOARD.height),
      ...[0.6, 0.9, 0.75, 1.3, 1.7].map((h, i) => box(-1.4 + i * 0.7, 1.2, 0.12, 0.45, h, 0.08, [0x3b82f6, 0x8b5cf6, 0x14b8a6, 0x10b981, 0xf5b301][i])),
    ], 4.4, back + 0.1);
    this.station('stats', 4.4, back + 1.4, this.onWall(4.4, BOARD));
    // Maquette de l'entonnoir : ses colonnes montent avec les vraies candidatures.
    this.solid(funnel(this.data.funnel), 5.2, 1.2, 3.4, 1, 1.1);
    this.solid(counter(3.2, 0x7a4b2c), -0.2, -0.4, 3.2, 1, COUNTER);
    this.talk('hall', -0.2, -1.4, 3);
    this.put(RUG(0xb8433f, 4, 2.8), 0, 1.7);
    for (const x of [-6.6, 6.6]) this.solid(PLANT, x, 3.4, 0.7, 0.7, 1);
    this.solid(SHELF, -0.5, back + 0.35, 2.2, 0.6, 2.6);
  }

  private post(): void {
    this.shell(0xc7ccd4, 0xfbe9b0, 0x2f5fa8, 'tiles');
    const back = -this.depth / 2;
    this.put(notes(this.data.reminders, 0xd8433f, BOARD.width, BOARD.height), -3.4, back + 0.1);
    this.station('post', -3.4, back + 1.4, this.onWall(-3.4, BOARD));
    this.solid(LETTERS, 1.1, back + 0.35, 3.4, 0.6, 2.5);
    this.solid(counter(4.4, 0x2f5fa8), 1.8, -0.6, 4.4, 1, COUNTER);
    this.talk('post', 1.8, -1.6, 3);
    for (const [x, z] of [[5.4, -3.4], [5.3, 2.8], [-5.4, 2.6]]) this.solid(PARCELS, x, z, 1, 0.9, 1.2);
    this.solid(SHELF, 4.2, back + 0.35, 2.2, 0.6, 2.6);
    this.put(RUG(0x2f5fa8, 4, 2.8), 0, 1.7);
  }

  private cafe(): void {
    this.shell(0x8a5a38, 0xf6d9c4, 0x4a7f6a);
    const back = -this.depth / 2;
    this.solid(COFFEE, -2.6, back + 1.7, 3.6, 1.1, 1.2);
    this.talk('cafe', -2.3, back + 0.6, 3);
    this.spots[this.spots.length - 1].view = 0.6;
    this.put(chalkboard(BOARD.width, BOARD.height), 3, back + 0.1);
    this.station('training', 3, back + 1.4, this.onWall(3, BOARD));
    this.solid(TABLE, 3.4, 1.4, 1.2, 1.2, 0.9);
    for (const x of [2.1, 4.7]) this.solid(STOOL, x, 1.4, 0.5, 0.5, 0.6);
    this.solid(TABLE, -4, 2.2, 1.2, 1.2, 0.9);
    this.solid(STOOL, -2.8, 2.2, 0.5, 0.5, 0.6);
    this.solid(PLANT, 5.8, -3.7, 0.7, 0.7, 1);
    this.solid(PLANT_LAMP, 5.7, 3.4, 0.4, 0.4, 2);
    // Sa tasse, sur le comptoir
    this.put(PAW_MUG, -3.25, back + 1.95, 0.5, COUNTER, this.root);
  }

  private workshop(): void {
    this.shell(0x9aa3ad, 0xb9cad6, 0x4b5f70, 'tiles');
    const back = -this.depth / 2;
    this.solid(WORKBENCH, -2.9, back + 0.8, 3.8, 1.1, 1.2);
    this.put(pegboard(SMALL_BOARD.width, SMALL_BOARD.height, 1.35), -2.9, back + 0.1);
    this.station('settings', -2.9, back + 2.1, this.onWall(-2.9, SMALL_BOARD, 1.35));
    this.solid(computer(0xffd9a0), 2.6, back + 0.8, 2.2, 1.1, 1.2);
    this.station('about', 2.6, back + 2, this.on(SCREEN, 2.6, back + 0.8), 'about');
    this.solid(PARCELS, 5.1, back + 0.7, 1, 0.9, 1.2);
    this.talk('workshop', 0.1, 0.2, 1.9);
    this.solid(SHELF, 5.4, 1, 0.6, 2.2, 2.6, -Math.PI / 2);
    this.put(RUG(0xf2a03d, 3.4, 2.6), 0, 1.4);
  }

  private company(company: Company): void {
    const seed = seedOf(company.key);
    const walls = [0xf4e2c3, 0xdcebe6, 0xe5e2f3, 0xf7dcd0, 0xe3edf7];
    const accents = [0x3f8f8a, 0xc24a35, 0x3c78c8, 0x7a5bb0, 0xb8741e];
    const { silent, industry } = company;
    const decor = industry && INTERIORS[industry];
    const faded = (color: number) => (silent ? mix(color, 0x8f8a80, 0.55) : color);
    const accent = faded(decor?.accent ?? accents[(seed >>> 3) % accents.length]);
    this.shell(faded(decor?.floor ?? pick([0xc99a62, 0xb9c0c8, 0xa8785a], (seed % 97) / 97)), faded(decor?.wall ?? walls[seed % walls.length]), accent, decor?.style ?? (seed % 2 ? 'planks' : 'tiles'));
    const back = -this.depth / 2;
    const side = this.width / 2;
    // Le nom en lettres de cubes, derrière l'accueil
    const plate = nameplate(this.kit, company.name, side * 2 - 5, accent);
    plate.object.position.set(0, 2.45, back + 0.06);
    this.plates.push(plate);
    this.walls.north.group.add(plate.object);
    this.solid(counter(3.2, accent), 0, back + 1.9, 3.2, 1, COUNTER);
    this.host(silent ? 'skeleton' : RECEPTION[seed % RECEPTION.length], 0, back + 0.9, { type: 'reception', company: company.key }, 2.9, industry);
    const shown = company.applications.slice(0, MAX_DESKS);
    const perRow = shown.length === 1 ? 1 : Math.min(3, shown.length);
    shown.forEach((application, i) => {
      const x = (i % 3 - (perRow - 1) / 2) * 4 + (perRow === 1 ? 2.6 : 0);
      const z = back + 4.6 + Math.floor(i / 3) * 3;
      this.solid(folderDesk(this.data.colorOf(application.id)), x, z, 2.2, 1.1, 1.1);
      this.desks.set(application.id, { x, z });
      this.spots.push({ id: `application-${application.id}`, x, z: z + 1.3, radius: 1.5, action: { type: 'application', company: company.key, id: application.id }, marker: 2.6, surface: this.on(DOSSIER, x, z) });
    });
    this.solid(silent ? WITHERED : PLANT, -side + 0.7, back + 0.8, 0.7, 0.7, 1);
    if (silent) this.neglect(shown.length);
    const dusty = (model: Model): Model => (silent ? model.map((p) => ({ ...p, glow: undefined, color: mix(p.color, 0x8f8a80, 0.5) })) : model);
    this.solid(decor ? dusty(decor.shelf) : SHELF, side - 1.3, back + 0.35, 2.2, 0.6, 2.6);
    if (decor) {
      // De part et d'autre de l'entrée : ce que l'entreprise a de plus beau à montrer, puis deux affiches.
      const front = this.depth / 2;
      this.solid(dusty(decor.centrepiece), side - 1.3, front - 1.3, 1.4, 1.4, 2);
      const posters: readonly [number, number][] = [[-side + 0.1, Math.PI / 2], [side - 0.1, -Math.PI / 2]];
      posters.forEach(([x, yaw]) => this.put(dusty(decor.poster), x, front - 4, yaw));
    }
    if (perRow === 1 || shown.length === 0) {
      this.solid(SOFA, -side + 1, back + 4.2, 1.1, 2.7, 0.7, Math.PI / 2);
      this.put(RUG(accent, 4, 3), -0.6, back + 4.6);
    }
  }

  /** Personne n'est passé depuis longtemps : toiles, poussière et lumière éteinte. */
  private neglect(desks: number): void {
    const [side, back, front] = [this.width / 2, -this.depth / 2, this.depth / 2];
    this.sun.intensity = 1.1;
    this.put(cobweb(1, WALL_HEIGHT - 0.1, 1.7), side - 0.05, back + 0.08);
    this.put(cobweb(-1, WALL_HEIGHT - 0.1, 1.3), -side + 0.05, back + 0.08);
    this.put(cobweb(1, WALL_HEIGHT - 0.1, 1.5), -side + 0.08, back + 1.6, Math.PI / 2, 0, this.walls.west.group);
    this.put(cobweb(-1, WALL_HEIGHT - 0.1, 1.5), side - 0.08, back + 1.7, -Math.PI / 2, 0, this.walls.east.group);
    // Entre le comptoir et le sol, et sur chaque bureau
    this.put(cobweb(1, COUNTER, 0.6), 1.6, back + 2.42, 0, 0, this.root);
    [...this.desks.values()].slice(0, desks).forEach(({ x, z }, i) => this.put(cobweb(i % 2 ? 1 : -1, 2.05, 0.9), x + (i % 2 ? 0.86 : -0.86), z + 0.08, 0, 0, this.root));
    for (let i = 0; i < 9; i++) this.put(DUST, (hash(i, 1) - 0.5) * (this.width - 1.5), back + 2.8 + hash(i, 2) * (front - back - 4), hash(i, 3) * 6, 0, this.root);
    for (let i = 0; i < 26; i++) {
      const mote = this.put([box(0, 0, 0, 0.0625, 0.0625, 0.0625, 0xf5efdf, { glow: 'light' })], (hash(i, 5) - 0.5) * this.width * 0.9, (hash(i, 6) - 0.5) * this.depth * 0.85, 0, 0.4 + hash(i, 7) * 2.6, this.root);
      mote.scale.setScalar(0.5);
      mote.userData.y = mote.position.y;
      this.motes.push(mote);
    }
  }

  update(dt: number, time: number, player: { x: number; z: number }): void {
    this.motes.forEach((mote, i) => {
      mote.position.y = (mote.userData.y as number) + Math.sin(time * 0.5 + i * 1.7) * 0.3;
      mote.position.x += Math.sin(time * 0.35 + i) * dt * 0.08;
    });
    this.pads.forEach((pad, i) => pad.scale.setScalar(1 + Math.sin(time * 2.4 + i) * 0.07));
    this.emblems.forEach((emblem, i) => {
      emblem.position.y += Math.sin(time * 2 + i * 1.3) * dt * 0.09;
    });
    if (this.frame?.object.visible) this.frame.object.scale.setScalar(1 + Math.sin(time * 5) * 0.02);
    for (const host of this.hosts) {
      const { position, rotation } = host.root;
      const near = Math.hypot(player.x - position.x, player.z - position.z) < 5;
      const wanted = near ? Math.atan2(player.x - position.x, player.z - position.z) : 0;
      rotation.y += (wanted - rotation.y) * Math.min(1, dt * 5);
      host.update(dt, time, { speed: 0, talking: near });
    }
  }

  dispose(): void {
    Object.values(this.walls).forEach(({ group }) => this.kit.fade(group, 1));
    this.plates.forEach((plate) => plate.dispose());
    this.sun.dispose();
    this.root.clear();
  }
}

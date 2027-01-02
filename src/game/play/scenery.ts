import { Color, type Scene } from 'three';
import type { GameAudio } from '../core/audio';
import type { Effects } from '../core/effects';
import type { Input } from '../core/input';
import { Kit } from '../core/kit';
import { DRESSES } from '../models/seasons';
import type { Season } from '../season';
import { Counter } from '../tally';
import { SERVICE_SITES, doorstep, type Layout } from '../world/layout';
import type { Room } from '../world/room';
import type { Terrain } from '../world/terrain';
import type { Town } from '../world/town';
import type { Place, Zone } from '../world/zone';
import type { Doorway, EngineEvents, World } from './types';

interface Tools {
  scene: Scene;
  audio: GameAudio;
  effects: Effects;
  events: EngineEvents;
  input: Input;
  season: Season;
}

const INDOORS = new Color(0x1d2433);

/** Ce que partagent les rouages du jeu : leurs outils, la ville du moment, et la pièce où l'on est. */
export class Scenery {
  readonly season: Season;
  readonly kit: Kit;
  readonly scene: Scene;
  readonly audio: GameAudio;
  readonly effects: Effects;
  readonly events: EngineEvents;
  readonly input: Input;
  /** Pour la page des statistiques. */
  readonly counter = new Counter();
  /** Secondes de jeu écoulées. */
  time = 0;
  /** Le pont mène à l'autre île. */
  open = true;
  /** Outil de la console : traverser tout. */
  noclip = false;
  world: World | null = null;
  room: Room | null = null;
  place: Place | null = null;
  /** Porte par laquelle on est entré : on ressort par là, même si l'entreprise a déménagé entre-temps. */
  door: Doorway | null = null;

  constructor({ scene, audio, effects, events, input, season }: Tools) {
    this.season = season;
    this.kit = new Kit(DRESSES[season]);
    this.scene = scene;
    this.audio = audio;
    this.effects = effects;
    this.events = events;
    this.input = input;
  }

  /** La ville existe dès la fin du chargement, avant la première image. */
  get town(): Town {
    return this.world!.town;
  }

  get layout(): Layout {
    return this.world!.layout;
  }

  get terrain(): Terrain {
    return this.world!.terrain;
  }

  get zone(): Zone {
    return this.room ?? this.town;
  }

  doorOf(place: Place): Doorway | null {
    const site = 'service' in place ? (this.layout.lab?.services ?? SERVICE_SITES).find((s) => s.id === place.service) : this.town.lotOf(place.company);
    return site ? { ...doorstep(site.x, site.z, site.yaw, 3), yaw: site.yaw } : null;
  }

  install(world: World): void {
    this.world = world;
    this.scene.add(world.town.root, world.sky.root, world.water.mesh, world.weather.points);
    this.showTown(this.room === null);
  }

  demolish(): void {
    if (!this.world) return;
    const { town, sky, water, weather } = this.world;
    this.scene.remove(town.root, sky.root, water.mesh, weather.points);
    town.dispose();
    sky.dispose();
    water.dispose();
    weather.dispose();
  }

  /** Dehors, la ville et son ciel ; dedans, un fond uni. */
  showTown(on: boolean): void {
    const { town, sky, water, weather } = this.world!;
    town.root.visible = sky.root.visible = water.mesh.visible = weather.points.visible = on;
    this.scene.background = on ? null : INDOORS;
    if (on) sky.attach(this.scene);
    else this.scene.fog = null;
  }
}

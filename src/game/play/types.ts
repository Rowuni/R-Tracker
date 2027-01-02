import type { Group } from 'three';
import type { Turbo } from '../core/drive';
import type { Command, PadKey } from '../core/input';
import type { ScreenRect } from '../core/shot';
import type { Save, Scent } from '../save';
import type { Season } from '../season';
import type { City } from '../world/addresses';
import type { Layout } from '../world/layout';
import type { RoomData } from '../world/room';
import type { Sky, Water } from '../world/sky';
import type { Terrain } from '../world/terrain';
import type { Town } from '../world/town';
import type { Weather } from '../world/weather';
import type { Action, PanelId, Place } from '../world/zone';

/** Ce que l'interface demande de montrer. */
export type View =
  /** Une page, sur le tableau, l'écran ou le dossier qui lui correspond ; à défaut, dans le carnet. */
  | { kind: 'page'; panel?: PanelId; application?: string }
  | { kind: 'talk'; spot: string }
  /** Le renard lui-même, pour essayer un chapeau. */
  | { kind: 'self' }
  /** La vitrine des succès, à côté d'un panneau. */
  | { kind: 'shelf' };

export type Limit = 'water' | 'wind' | 'bridge';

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
  /** Le flair n'a rien trouvé de ce qu'il cherche. */
  onLost(scent: Scent): void;
  /** Une étoile filante vient de tomber près du renard. */
  onStar(): void;
  /** Les offres cachées en ville ne sont plus les mêmes. */
  onShuffle(): void;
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

export interface EngineOptions {
  save: Save;
  day: string;
  data: RoomData;
  events: EngineEvents;
  season: Season;
}

/** Les adresses, et si le pont mène à l'autre île. */
export interface CityPlan extends City {
  open: boolean;
}

export type Outfit = Pick<Save, 'hat' | 'coat' | 'scarf'>;

/** Ce que le joueur a déjà fait, pour le tutoriel : mètres, radians, ou nombre de fois. */
export interface Deeds {
  walked: number;
  ran: number;
  looked: number;
  jumped: number;
  sniffed: number;
}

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

/** Le véhicule que conduit le renard. */
export interface Ride {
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

/** Une ville entière : ce que l'on construit d'un bloc et que l'on échange. */
export interface World {
  layout: Layout;
  terrain: Terrain;
  town: Town;
  sky: Sky;
  water: Water;
  weather: Weather;
}

/** Un endroit, et vers où l'on regarde en y arrivant. */
export interface Doorway {
  x: number;
  z: number;
  yaw: number;
}


import type { Group } from 'three';
import type { Colliders } from '../core/colliders';
import type { Point } from '../core/nav';
import type { Surface } from '../core/shot';
import type { ServiceId } from '../models/services';
import type { OfferKind } from '../offers';
import type { StopId } from './buses';

export type Place = { service: ServiceId } | { company: string };
export type NpcId = ServiceId | 'port' | 'sage' | 'merchant' | `villager-${number}`;
export type PanelId =
  | 'pipeline' | 'list' | 'dashboard' | 'wardrobe' | 'browser' | 'triage' | 'ready' | 'assistant' | 'new'
  | 'shop' | 'stats' | 'trophies' | 'post' | 'import' | 'export' | 'backup' | 'settings' | 'about' | 'training';

export type Action =
  | { type: 'enter'; place: Place }
  | { type: 'leave' }
  | { type: 'panel'; panel: PanelId }
  | { type: 'talk'; npc: NpcId }
  | { type: 'reception'; company: string }
  | { type: 'application'; company: string; id: string }
  | { type: 'plot' }
  | { type: 'bridge' }
  | { type: 'duckling'; index: number }
  | { type: 'offer'; id: string; kind: OfferKind }
  | { type: 'sleep' }
  | { type: 'bus'; stop: StopId }
  | { type: 'drive'; car: string; bike?: boolean }
  /** `riding` : on arrive au volant ; `stored` : le garage est occupé. */
  | { type: 'garage'; riding: boolean; stored: boolean };

/** Endroit où une touche déclenche quelque chose. */
export interface Spot {
  id: string;
  x: number;
  y?: number;
  z: number;
  radius: number;
  action: Action;
  /** Hauteur du repère flottant ; absent : pas de repère. */
  marker?: number;
  /** Tableau, écran ou dossier où la page s'affiche. */
  surface?: Surface;
  /** Visage de la personne à qui l'on parle. */
  face?: { x: number; y: number; z: number };
  /** D'où regarder la conversation, si le décor gêne sous l'angle habituel. */
  view?: number;
}

/** Ligne jaune à pied ou en voiture, flair, ou promenade d'un habitant. */
export type RouteUse = 'line' | 'drive' | 'nose' | 'walk';

/** Un lieu où l'on se promène : la ville, ou l'intérieur d'un bâtiment. */
export interface Zone {
  readonly root: Group;
  readonly colliders: Colliders;
  readonly spots: readonly Spot[];
  height(x: number, z: number): number;
  /** Prochaine étape d'un long trajet ; le but lui-même s'il est assez près. */
  leg(from: Point, to: Point, use?: RouteUse): Point;
  /** `budget` : temps accordé, en millisecondes. null : aucun trajet ; undefined : la recherche continue au prochain appel. */
  route(from: Point, to: Point, budget?: number, use?: RouteUse): Point[] | null | undefined;
  update(dt: number, time: number, player: { x: number; y: number; z: number }): void;
  dispose(): void;
}

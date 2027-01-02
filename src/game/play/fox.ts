import { Vector3, type Group } from 'three';
import { Actor } from '../core/actor';
import type { Point } from '../core/nav';
import { HATS, HAT_AT, PROPELLER, PROPELLER_AT, foxRig } from '../models/characters';
import { WATER_LEVEL } from '../world/layout';
import type { Scenery } from './scenery';
import type { Deeds, Doorway, Outfit, Ride } from './types';

const RADIUS = 0.48;
/** À la nage, il a la tête hors de l'eau. */
export const AFLOAT = WATER_LEVEL - 0.42;
/** Là où l'on arrive en ville. */
const START = { x: 0, z: 13, heading: Math.PI } as const;

/** Le renard : où il est, ce qu'il fait, et ce qu'il porte. */
export class Fox {
  readonly position = new Vector3(START.x, 0, START.z);
  heading: number = START.heading;
  readonly velocity = new Vector3();
  grounded = true;
  swimming = false;
  flying = false;
  /** Vitesse à pied, en m/s. */
  pace = 0;
  walkTo: (Point & { stuck: number }) | null = null;
  ride: Ride | null = null;
  readonly deeds: Deeds = { walked: 0, ran: 0, looked: 0, jumped: 0, sniffed: 0 };
  actor!: Actor;
  /** Hélice de la casquette ; null s'il ne la porte pas. */
  blades: Group | null = null;
  private outfit: Outfit | null = null;
  private hat: Group | null = null;
  private readonly scenery: Scenery;

  constructor(scenery: Scenery) {
    this.scenery = scenery;
  }

  /** Vitesse au volant, en m/s ; 0 à pied. */
  get speed(): number {
    return this.ride?.speed ?? 0;
  }

  /** Position dehors, même quand il est dans une pièce. */
  get outside(): Doorway {
    const { place, door } = this.scenery;
    return place && door ? door : { x: this.position.x, z: this.position.z, yaw: this.heading };
  }

  backToStart(): void {
    this.position.set(START.x, 0, START.z);
    this.heading = START.heading;
  }

  halt(): void {
    this.velocity.set(0, 0, 0);
    this.walkTo = null;
  }

  wear({ hat, coat, scarf }: Outfit): void {
    const { outfit, scenery: { kit, scene } } = this;
    if (outfit && outfit.hat === hat && outfit.coat === coat && outfit.scarf === scarf) return;
    if (!outfit || outfit.coat !== coat || outfit.scarf !== scarf) {
      if (outfit) this.actor.root.removeFromParent();
      this.actor = new Actor(kit, foxRig(coat, scarf), `fox:${coat}:${scarf}`);
      (this.ride?.root ?? scene).add(this.actor.root);
      this.hat = null;
    }
    this.outfit = { hat, coat, scarf };
    if (this.hat) this.actor.bone('head').remove(this.hat);
    this.hat = kit.object(HATS[hat], { voxel: 0.0625, sheltered: true }, `hat:${hat}`);
    this.hat.position.set(...HAT_AT);
    this.actor.bone('head').add(this.hat);
    this.blades = null;
    if (hat === 'propeller') {
      this.blades = kit.object(PROPELLER, { voxel: 0.0625, sheltered: true }, 'propeller');
      this.blades.position.set(...PROPELLER_AT);
      this.hat.add(this.blades);
    } else this.setFlying(false);
  }

  setFlying(flying: boolean): void {
    if (flying === this.flying) return;
    this.flying = flying;
    if (!flying) this.scenery.audio.propeller(null);
    this.scenery.events.onFly(flying);
  }

  /** Hauteur sous ses pattes : le sol, ou l'obstacle sur lequel il est monté. */
  floor(from = this.position.y): number {
    const { position: { x, z }, scenery: { zone } } = this;
    return Math.max(zone.height(x, z), zone.colliders.floor(x, from, z, RADIUS));
  }

  /** Le pose au sol, hors des murs. */
  settle(): void {
    const { position: p, scenery } = this;
    // L'autre île vient de se refermer : une autre recherche, ou une base d'essai.
    if (!scenery.room && !scenery.open && p.x < scenery.layout.bridge.x) p.set(START.x, 0, START.z);
    this.setFlying(false);
    const { x, z } = scenery.zone.colliders.pushBody(p.x, p.y, p.z, this.heading);
    p.x = x;
    p.z = z;
    p.y = Math.max(this.floor(p.y + 0.5), AFLOAT);
    this.velocity.set(0, 0, 0);
  }
}

import type { Vector3 } from 'three';
import { Actor } from '../core/actor';
import type { Point } from '../core/nav';
import { turnBetween } from '../core/shot';
import { DUCKLING } from '../models/characters';
import { WATER_LEVEL } from '../world/layout';
import type { Fox } from './fox';
import type { Scenery } from './scenery';

/** Pas retenus derrière le renard. */
const STEPS = 60;

/** Les canetons marchent dans les pas du renard ; s'il vole ou file à vélo, ils battent des ailes derrière lui. */
export class Ducklings {
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private readonly ducks: Actor[] = [];
  private readonly trail: Vector3[] = [];

  constructor(fox: Fox, scenery: Scenery) {
    this.fox = fox;
    this.scenery = scenery;
  }

  adopt(): void {
    const duck = new Actor(this.scenery.kit, DUCKLING, 'duckling', this.ducks.length * 1.1);
    duck.root.position.copy(this.fox.position);
    this.ducks.push(duck);
    this.scenery.scene.add(duck.root);
  }

  /** Les anciens pas ne mènent plus au renard. */
  forgetTrail(): void {
    this.trail.length = 0;
  }

  hide(): void {
    this.ducks.forEach((duck) => { duck.root.visible = false; });
  }

  /** Les voilà de nouveau, tout près de lui. */
  gather(): void {
    this.forgetTrail();
    this.ducks.forEach((duck) => {
      duck.root.visible = true;
      duck.root.position.copy(this.fox.position);
    });
  }

  shift(move: (p: Point) => void): void {
    this.forgetTrail();
    this.ducks.forEach((duck) => move(duck.root.position));
  }

  update(dt: number): void {
    if (this.ducks.length === 0) return;
    const { trail, fox: { position } } = this;
    if (!trail[0] || trail[0].distanceTo(position) > 0.25) trail.unshift(position.clone());
    trail.length = Math.min(trail.length, STEPS);
    this.ducks.forEach((duck, i) => this.lead(duck, i, dt));
  }

  private lead(duck: Actor, i: number, dt: number): void {
    const { trail, fox, scenery: { zone, time } } = this;
    const goal = trail[Math.min(trail.length - 1, 4 + i * 3)] ?? fox.position;
    const at = duck.root.position;
    const gap = Math.hypot(goal.x - at.x, goal.z - at.z);
    if (gap > 25) at.copy(goal);
    if (gap > 0.08) {
      const step = Math.min(gap, dt * Math.max(2, gap * 5));
      at.x += ((goal.x - at.x) / gap) * step;
      at.z += ((goal.z - at.z) / gap) * step;
      duck.root.rotation.y += turnBetween(duck.root.rotation.y, Math.atan2(goal.x - at.x, goal.z - at.z)) * Math.min(1, dt * 10);
    }
    const surface = Math.max(zone.height(at.x, at.z), WATER_LEVEL - 0.08, Math.min(goal.y + 0.3, zone.colliders.floor(at.x, goal.y + 0.3, at.z, 0.2)));
    // Chacun à sa hauteur, un peu en désordre ; ensuite, ils se posent en douceur.
    let aloft = surface;
    if (fox.flying) aloft = Math.max(surface, goal.y - 0.3 + Math.sin(time * 3 + i * 2) * 0.16);
    else if (Math.abs(fox.speed) > 4) aloft = surface + 0.9 + Math.sin(time * 4 + i * 2) * 0.14;
    at.y += (aloft - at.y) * Math.min(1, dt * (at.y - surface > 0.6 ? 4 : 12));
    duck.update(dt, time, { speed: gap > 0.15 ? 4 : 0, flying: at.y > surface + 0.3 });
  }
}

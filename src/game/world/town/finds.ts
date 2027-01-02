import type { Object3D } from 'three';
import { Actor } from '../../core/actor';
import { random, seedOf } from '../../core/model';
import type { Point } from '../../core/nav';
import { DUCKLING, GRAPES } from '../../models/characters';
import { BOULEVARD, DECK_TOP, PARK, POND } from '../layout';
import { GRASS } from '../surfaces';
import type { Site } from './site';

const GRAPES_A_DAY = 15;

/** Une cachette ; `y` : au-dessus d'un objet, sinon au sol. */
type Hideout = Point & { y?: number };

interface Hidden {
  grapes: readonly Hideout[];
  ducklings: readonly Point[];
}

export interface Find extends Point {
  icon: 'grapes' | 'duckling';
}

/** Les raisins et les canetons cachés en ville. */
export class Finds {
  private readonly site: Site;
  private readonly grapes = new Map<number, Object3D>();
  private readonly ducklings = new Map<number, Actor>();
  private hidden: Hidden | null = null;

  constructor(site: Site) {
    this.site = site;
  }

  /** Cachettes possibles des raisins et des canetons : rien n'y pousse. */
  reserve(): void {
    const { grapes, ducklings } = this.finders;
    [...grapes, ...ducklings].forEach(({ x, z }) => this.site.taken.add(x, z, 1.6));
  }

  /** Tirées une seule fois : ensuite, ces places sont prises. */
  private get finders(): Hidden {
    this.hidden ??= { grapes: this.grapeSpots(), ducklings: this.ducklingSpots() };
    return this.hidden;
  }

  /** Les mêmes toute la journée ; toutes en ville tant que le pont est fermé. */
  private grapeSpots(): Hideout[] {
    const rand = random(seedOf(this.site.day));
    const { layout } = this.site;
    const { town, far, camp } = layout;
    const spots: Hideout[] = [
      this.site.open ? { x: camp.x + 4, z: camp.z + 5 } : { x: PARK.x + 20, z: PARK.z + 7 }, { x: 49, z: 80.1, y: 2.1 }, { x: 6.5, z: 122, y: DECK_TOP }, { x: 23, z: 100, y: DECK_TOP }, { x: POND.x, z: POND.z, y: -1 }, { x: 94.5, z: 104, y: DECK_TOP },
    ];
    const between = (a: number, b: number) => a + rand() * (b - a);
    const near = { west: Math.max(town.west, -170), east: Math.min(town.east, 170), north: Math.max(town.north, -170) };
    /** Rues du centre : une grappe sur trois s'y cache, au bord du trottoir. */
    const streets = layout.near.streets.filter(({ middle }) => Math.hypot(middle.x, middle.z) < 170);
    const across = (): Point => {
      if (this.site.open && spots.length > 12) return { x: between(Math.max(far.town.west, far.town.east - 150), far.town.east), z: between(Math.max(far.town.north, BOULEVARD - 110), BOULEVARD + 20) };
      if (spots.length % 3 !== 0) return { x: between(near.west, near.east), z: between(near.north, town.south) };
      const street = streets[Math.floor(rand() * streets.length)];
      return street.beside(between(4, street.length - 4), (rand() - 0.5) * 11);
    };
    while (spots.length < GRAPES_A_DAY) {
      let spot = across();
      for (let attempt = 1; attempt < 60 && !this.site.vacant(spot.x, spot.z); attempt++) spot = across();
      spots.push(spot);
    }
    return spots;
  }

  hideGrapes(found: readonly number[]): void {
    this.finders.grapes.forEach(({ x, z, y = this.site.ground(x, z) }, i) => {
      if (found.includes(i)) return;
      const object = this.site.kit.object(GRAPES, { voxel: 0.0625, sheltered: true }, 'grapes');
      object.position.set(x, y + 0.45, z);
      object.userData.y = y + 0.45;
      this.site.root.add(object);
      this.grapes.set(i, object);
    });
  }

  /** Grappe à portée de museau, retirée du décor. */
  takeGrapes(x: number, y: number, z: number): number | null {
    for (const [index, object] of this.grapes) {
      const p = object.position;
      if (Math.hypot(p.x - x, p.z - z) > 1.15 || Math.abs(p.y - y) > 1.8) continue;
      this.site.root.remove(object);
      this.grapes.delete(index);
      this.site.effects.sparkle(p.x, p.y, p.z, 0x9a6fd0);
      return index;
    }
    return null;
  }

  private ducklingSpots(): Point[] {
    const { layout } = this.site;
    const { camp } = layout;
    /** Un coin de jardin, derrière les maisons, au plus près de ce point. */
    const garden = (x: number, z: number): Point => {
      const spots = Array.from({ length: 80 }, (_, i) => ({ x: x + Math.cos(i * 2.4) * Math.sqrt(i) * 5, z: z + Math.sin(i * 2.4) * Math.sqrt(i) * 5 }));
      return spots.find((p) => this.site.surfaces.at(p.x, p.z, 2) === GRASS && layout.near.blockAt(p.x, p.z) && this.site.vacant(p.x, p.z)) ?? { x, z };
    };
    return [{ x: POND.x + 9.6, z: POND.z + 3 }, { x: -6, z: 122 }, garden(58, -78), garden(-50, -95), this.site.open ? { x: camp.x - 9, z: camp.z + 5 } : garden(12, -104)];
  }

  hideDucklings(found: readonly number[]): void {
    this.finders.ducklings.forEach(({ x, z }, index) => {
      if (found.includes(index)) return;
      const actor = new Actor(this.site.kit, DUCKLING, 'duckling', index * 2);
      const floor = this.site.ground(x, z);
      actor.root.position.set(x, floor, z);
      actor.root.userData.y = floor;
      actor.root.rotation.y = index * 1.3;
      this.site.root.add(actor.root);
      this.ducklings.set(index, actor);
      this.site.setPassing(`duckling-${index}`, { id: `duckling-${index}`, x, z, y: floor, radius: 2, action: { type: 'duckling', index }, marker: 1.1 });
    });
  }

  takeDuckling(index: number): Point | null {
    const actor = this.ducklings.get(index);
    if (!actor) return null;
    this.site.root.remove(actor.root);
    this.ducklings.delete(index);
    this.site.setPassing(`duckling-${index}`, null);
    const { x, y, z } = actor.root.position;
    this.site.effects.sparkle(x, y + 0.5, z, 0xffd84d);
    return { x, z };
  }

  get finds(): Find[] {
    const at = (icon: Find['icon'], { x, z }: Point): Find => ({ icon, x, z });
    return [...[...this.ducklings.values()].map((a) => at('duckling', a.root.position)), ...[...this.grapes.values()].map((o) => at('grapes', o.position))];
  }

  /** La trouvaille la plus proche, pour le flair du renard. */
  nearestFind(x: number, z: number): Point | null {
    return this.finds.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  }

  update(dt: number, time: number): void {
    this.ducklings.forEach((actor) => {
      actor.root.position.y = (actor.root.userData.y as number) + Math.max(0, Math.sin(time * 5 + actor.root.position.x)) * 0.22;
      actor.update(dt, time, { speed: 0 });
    });
    this.grapes.forEach((object, i) => {
      object.rotation.y = time * 1.6 + i;
      object.position.y = (object.userData.y as number) + Math.sin(time * 2.2 + i) * 0.12;
    });
  }
}

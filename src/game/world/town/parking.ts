import type { Point } from '../../core/nav';
import { BIKES } from '../../models/cars';
import { GARAGE_BAY, GARAGE_SITE } from '../hub/home';
import type { Ready } from '../hub/rack';
import { CAR_RECIPES } from '../recipes';
import type { Item } from '../sectors';
import type { Spot } from '../zone';
import type { Site } from './site';

export interface Parked extends Point {
  kind: number;
  yaw: number;
}

/** Les véhicules garés dans la ville, et celui qui dort au garage. */
export class Parking {
  private readonly site: Site;
  private readonly parked = new Map<string, Parked & { item: Item }>();
  private rides = 0;
  private garage: { kind: number; item: Item } | null = null;
  private readonly garageSpots = new Map<string, Spot>();

  constructor(site: Site) {
    this.site = site;
  }

  /** Inscrit au plan ce qui se trouve à un endroit précis, et les vélos qui y attendent. */
  settleIn({ items, bikes }: { items: readonly Item[]; bikes: readonly Ready[] }): void {
    for (const item of items) {
      this.site.sectors.plan(item);
      this.site.taken.add(item.x, item.z, 1.2);
    }
    for (const bike of bikes) this.park(bike);
  }

  /** Ce que propose le garage, au volant ou à pied : toujours le même objet pour une même situation. */
  garageSpot(riding: boolean): Spot {
    const stored = this.garage !== null;
    const key = `${riding}:${stored}`;
    let spot = this.garageSpots.get(key);
    if (!spot) {
      spot = { ...this.site.fixedSpots.find((s) => s.id === 'garage')!, action: { type: 'garage', riding, stored } };
      this.garageSpots.set(key, spot);
    }
    return spot;
  }

  get stored(): number | null {
    return this.garage?.kind ?? null;
  }

  setGarage(kind: number | null): void {
    if (kind === this.stored) return;
    if (this.garage) this.site.sectors.uproot(this.garage.item);
    this.garage = null;
    if (kind === null) return;
    const item: Item = { ...GARAGE_BAY, yaw: GARAGE_SITE.yaw, y: 0.13, recipe: CAR_RECIPES[kind] };
    this.site.sectors.plan(item);
    this.site.sectors.settle(item);
    this.garage = { kind, item };
  }

  /** Gare une voiture ; `fresh` : elle vient d'être conduite, et se pose tout de suite. */
  park(car: Parked, fresh = false): string {
    const id = `car-${this.rides++}`;
    const { x, z, yaw, kind } = car;
    const spot: Spot = { id, x, z, y: 0, radius: 2.7, action: { type: 'drive', car: id, ...(BIKES.includes(kind) && { bike: true }) } };
    const item: Item = {
      x, z, yaw, y: this.site.ground(x, z), slope: this.site.slopeAt(x, z), recipe: CAR_RECIPES[kind],
      onShow: () => {
        this.site.setPassing(id, { ...spot, y: item.y });
        return () => this.site.setPassing(id, null);
      },
    };
    this.parked.set(id, { ...car, item });
    this.site.sectors.plan(item);
    if (fresh) this.site.sectors.settle(item);
    this.site.version++;
    return id;
  }

  /** Prend le volant : la voiture garée disparaît, elle devient celle du renard. */
  unpark(id: string): Parked | null {
    const car = this.parked.get(id);
    if (!car) return null;
    this.site.sectors.uproot(car.item);
    this.parked.delete(id);
    this.site.version++;
    return car;
  }

  /** La voiture couche ce qui est tendre sous elle ; rend le nombre de buissons écrasés. */
  trample(x: number, y: number, z: number, radius: number): number {
    this.site.stir(x, z, radius + 0.7);
    const dust = this.site.terrain.season === 'winter' ? 0xffffff : 0x78b552;
    let count = 0;
    for (const bush of this.site.colliders.yielding(x, y, z, radius)) {
      if (!bush.crush?.()) continue;
      this.site.effects.puff(bush.x, y + 0.4, bush.z, dust, 7);
      count++;
    }
    return count;
  }
}

import type { Model } from '../../core/model';
import { BIKES } from '../../models/cars';
import { BIKE_RACK } from '../../models/nature';
import type { Point } from '../layout';
import { PROP } from '../recipes';
import type { Item, Recipe } from '../sectors';

export const prop = (key: string, model: Model, extra: Partial<Recipe> = {}): Recipe => ({ key: `hub:${key}`, model, options: PROP, solid: true, ...extra });
export const RACK = prop('rack', BIKE_RACK);

export interface Ready extends Point {
  yaw: number;
  kind: number;
}
/** Deux vélos de part et d'autre d'arceaux posés là. */
export const onRack = ({ x, z }: Point, yaw: number, draw: (salt: number) => number): Ready[] =>
  [-0.55, 0.55].map((side, i) => {
    const across = side + 0.26 * Math.sign(side);
    return { x: x + across * Math.cos(yaw), z: z - across * Math.sin(yaw), yaw: yaw + (draw(i) < 0.5 ? 0 : Math.PI), kind: BIKES[Math.floor(draw(i + 7) * BIKES.length)] };
  });

/** Ce qui se pose à un endroit, et les vélos prêts à partir. */
export interface Furnishing {
  items: Item[];
  bikes: Ready[];
}

/** Pose des objets, à cette hauteur sauf mention contraire. */
export class Placer {
  readonly items: Item[] = [];
  private readonly floor: number;

  constructor(floor = 0) {
    this.floor = floor;
  }

  put(recipe: Recipe, x: number, z: number, yaw = 0, { y = this.floor, scale = 1 } = {}): void {
    this.items.push({ recipe, x, z, yaw, y, scale });
  }
}

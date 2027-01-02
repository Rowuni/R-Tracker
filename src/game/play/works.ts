import type { Company } from '../companies';
import type { Job } from '../core/job';
import type { Layout } from '../world/layout';
import { Sky, Water } from '../world/sky';
import { createTerrain } from '../world/terrain';
import { Town } from '../world/town';
import { Weather } from '../world/weather';
import type { Fox } from './fox';
import type { Scenery } from './scenery';
import type { CityPlan, World } from './types';

/** Temps accordé aux travaux, par image, en millisecondes. */
const BUDGET = 5;

/** Ce que le joueur a déjà pris en ville, et ce qu'il y a laissé. */
interface Progress {
  grapes: readonly number[];
  ducklings: readonly number[];
  garage: number | null;
}

interface Order {
  layout: Layout;
  companies: readonly Company[];
  city: CityPlan;
  /** De combien l'île d'en face s'écarte de l'ancienne. */
  shift?: number;
  onProgress?: (done: number) => void;
}

/** Les chantiers : bâtir la ville, puis l'agrandir en arrière-plan pendant que l'on joue. */
export class Works {
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private readonly day: string;
  private readonly progress: () => Progress;
  private current: { job: Job<World>; announce: boolean } | null = null;

  constructor(fox: Fox, scenery: Scenery, day: string, progress: () => Progress) {
    this.fox = fox;
    this.scenery = scenery;
    this.day = day;
    this.progress = progress;
  }

  *build({ layout, companies, city, shift = 0, onProgress = () => undefined }: Order): Job<World> {
    const { fox, scenery: { kit, effects, season } } = this;
    const terrain = createTerrain(layout, season);
    // Position au large, sur l'île fermée, ou dans une ville qui a changé de forme : on repart de la place.
    if (!this.scenery.world && (terrain.shore(fox.position.x, fox.position.z) > 8 || (!this.scenery.open && fox.position.x < layout.bridge.x))) fox.backToStart();
    const town = new Town(kit, layout, terrain, effects, this.day, this.scenery.open);
    town.setCompanies(companies, city.lots, false);
    yield* town.build();
    const { grapes, ducklings, garage } = this.progress();
    town.setGarage(garage);
    town.hideGrapes(grapes);
    town.hideDucklings(ducklings);
    onProgress(0.12);
    const { x, z } = fox.outside;
    const center = { x: isFar(x, layout) ? x + shift : x, z };
    yield* town.raise(center, (done) => onProgress(0.12 + done * 0.76));
    const water = new Water(terrain, center);
    yield;
    const sky = new Sky(kit, season);
    onProgress(0.9);
    return { layout, terrain, town, sky, water, weather: new Weather(season) };
  }

  /** Commence une ville plus grande ; `announce` : elle garde d'abord ses anciennes entreprises, les nouvelles sortiront de terre ensuite. */
  extend(order: Order, announce: boolean): void {
    this.current = { job: this.build({ ...order, shift: shiftBetween(this.scenery.layout, order.layout) }), announce };
  }

  cancel(): void {
    this.current = null;
  }

  /** Avance le chantier ; rend la nouvelle ville quand elle est prête. */
  advance(): { world: World; announce: boolean } | null {
    const { current } = this;
    if (!current) return null;
    const until = performance.now() + BUDGET;
    do {
      const step = current.job.next();
      if (!step.done) continue;
      this.current = null;
      return { world: step.value, announce: current.announce };
    } while (performance.now() < until);
    return null;
  }
}

/** L'île d'en face s'écarte quand la ville grandit. */
export const shiftBetween = (before: Layout, after: Layout): number => after.far.town.east - before.far.town.east;
/** Vrai sur l'île d'en face. */
export const isFar = (x: number, { town }: Layout): boolean => x < town.west - 60;

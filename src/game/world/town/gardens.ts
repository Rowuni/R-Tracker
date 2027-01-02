import { hash } from '../../core/model';
import { GAPS, RACK, YARDS } from '../../models/nature';
import { onRack } from '../hub/rack';
import { lakeside } from '../lakes';
import { KERB, SLOT, type Block, type Plan } from '../layout';
import { BUSH_RECIPE, PROP, TREE_RECIPES } from '../recipes';
import type { Placed } from '../sectors';
import type { Crew } from './crew';
import type { Site } from './site';

/** Un jardin commence derrière la rangée de maisons, à cette distance de la rue. */
const YARD_AWAY = 21;

/** Entre deux façades voisines : une haie, des vélos, des bacs… plutôt qu'un vide. */
export function buildGaps({ site, parking }: Pick<Crew, 'site' | 'parking'>): void {
  const places: Placed[][] = GAPS.map(() => []);
  const bushes: Placed[] = [];
  for (const plan of site.plans) {
    for (const street of plan.streets) {
      for (const side of [1, -1] as const) {
        const gates = site.doorsOf(street, side);
        for (let i = 1; i < gates.length; i++) {
          // Seulement entre deux bâtiments voisins : ailleurs, c'est un jardin.
          if (gates[i] - gates[i - 1] > SLOT + 3.5) continue;
          const at = (gates[i] + gates[i - 1]) / 2;
          const front = street.beside(at, side * (KERB + 2.4));
          if (!site.free(front.x, front.z, 0)) continue;
          const { ux, uz } = street.at(at);
          const put = (aside: number, yaw: number, scale: number): Placed => {
            const p = street.beside(at, side * (KERB + aside));
            return { ...p, y: site.ground(p.x, p.z), yaw, scale };
          };
          places[Math.floor(hash(front.x, front.z) * GAPS.length)].push(put(2.4, Math.atan2(-side * uz, side * ux), 0.88));
          bushes.push(put(5.4, at, 0.95), put(7.8, at + 1, 1.05));
        }
      }
    }
  }
  for (const rack of places[RACK]) for (const bike of onRack(rack, rack.yaw!, (salt) => hash(rack.x, rack.z, salt))) parking.park(bike);
  GAPS.forEach((model, i) => site.scatter(model, `gap:${i}`, places[i], { ...PROP, solid: true, reach: 3 }));
  site.sow(BUSH_RECIPE, bushes.filter(({ x, z }) => site.free(x, z, 0)));
}

/** Au milieu des pâtés de maisons : un lac s'il y a la place, des potagers, des balançoires et des arbres autour. */
export function buildYards({ site }: Pick<Crew, 'site'>): void {
  const places: Placed[][] = YARDS.map(() => []);
  const banks = { lake: (x: number, z: number) => site.terrain.lake(x, z), ground: (x: number, z: number) => site.ground(x, z), frozen: site.terrain.season === 'winter' };
  for (const plan of site.plans) {
    for (const block of plan.blocks) {
      const basin = site.terrain.basin(block);
      for (const item of basin ? lakeside(basin, banks) : []) {
        site.sectors.plan(item);
        site.taken.add(item.x, item.z, 1.6);
      }
      furnish(site, plan, block, places);
    }
  }
  YARDS.forEach((model, i) => site.scatter(model, `yard:${i}`, places[i], { ...PROP, solid: true, reach: 3 }));
}

/** Derrière les maisons, jamais entre elles et la rue ; `places` : où va chaque sorte de jardin. */
function furnish(site: Site, plan: Plan, block: Block, places: readonly Placed[][]): void {
  const [xs, zs] = [block.corners.map((c) => c.x), block.corners.map((c) => c.z)];
  const [west, north] = [Math.min(...xs), Math.min(...zs)];
  for (let x = west + SLOT; x < Math.max(...xs); x += SLOT) {
    for (let z = north + SLOT; z < Math.max(...zs); z += SLOT) {
      if (plan.blockAt(x, z) !== block || plan.distance(x, z, YARD_AWAY) < YARD_AWAY) continue;
      const local = x - west + block.rank;
      if (hash(local, z) < 0.6 && site.free(x, z, 1.8)) {
        places[Math.floor(hash(z, local) * YARDS.length)].push({ x, z, y: site.ground(x, z), slope: site.slopeAt(x, z), yaw: hash(z, local, 1) < 0.5 ? 0 : Math.PI });
        site.taken.add(x, z, 4);
      }
      const tree = { x: x + SLOT / 2, z: z + (hash(local, z, 1) - 0.5) * 6, yaw: x, scale: 0.8 + hash(z, local, 2) * 0.3 };
      if (!site.free(tree.x, tree.z, 0.5)) continue;
      site.sow(TREE_RECIPES[site.grove(tree.x, tree.z)], [{ ...tree, y: site.ground(tree.x, tree.z) }]);
      site.taken.add(tree.x, tree.z, 2.4);
    }
  }
}

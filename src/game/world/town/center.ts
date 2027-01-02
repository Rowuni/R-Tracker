import { Actor } from '../../core/actor';
import { critter } from '../../models/characters';
import { BENCH, STALL, STALL_STEP, TREES, flowerbed } from '../../models/nature';
import { waitingAt } from '../buses';
import { garden } from '../greens';
import { GARAGE_STOP, homeItems } from '../hub/home';
import { MARKET, plazaItems } from '../hub/plaza';
import { ESPLANADE, HOME_GROUNDS, HOME_LANE, SQUARE } from '../layout';
import { PlazaLife } from '../plaza-life';
import { BUS_STOP_RECIPE, HYDRANGEA_RECIPE, LARGE, PROP, TREE } from '../recipes';
import type { Spot } from '../zone';
import type { Crew } from './crew';

export function buildPlaza(crew: Crew): PlazaLife {
  const { site, parking } = crew;
  parking.settleIn(plazaItems());
  const life = new PlazaLife(site.kit, ({ x, z }) => site.colliders.free(x, 0.1, z, 0.5), site.terrain.season === 'winter');
  site.root.add(life.root);
  site.sow(BUS_STOP_RECIPE, site.stops);
  for (const stop of site.stops) site.addSpot({ id: `bus-${stop.id}`, ...waitingAt(stop), radius: 1.9, action: { type: 'bus', stop: stop.id }, marker: 3.3 });
  openMarket(crew);
  return life;
}

function openMarket({ site, machinery, villagers }: Crew): void {
  const [x, z, yaw] = [MARKET.x, MARKET.z, -Math.PI / 2];
  site.solid(STALL, 'stall', x, z, yaw);
  const merchant = new Actor(site.kit, critter('hedgehog'), 'hedgehog', 2);
  merchant.root.position.set(x - STALL_STEP.z, STALL_STEP.height, z);
  merchant.root.rotation.y = yaw;
  const spot: Spot = { id: 'npc-merchant', x: x - 1.9, z, radius: 2.4, action: { type: 'talk', npc: 'merchant' }, marker: 3.7, face: { x: x + 0.4, y: 1.4, z } };
  site.addSpot(spot);
  machinery.pad(x - 1.9, z);
  villagers.keep(merchant);
}

export function buildHome({ site, parking }: Pick<Crew, 'site' | 'parking'>): void {
  const { x, z, w, d } = HOME_GROUNDS;
  // Rien ne pousse tout seul dans un jardin tenu.
  for (let dx = -w / 2; dx <= w / 2; dx += 3) for (let dz = -d / 2; dz <= d / 2; dz += 3) site.taken.add(x + dx, z + dz, 2.4);
  for (let dz = -HOME_LANE.d / 2; dz <= HOME_LANE.d / 2; dz += 3) site.taken.add(HOME_LANE.x, HOME_LANE.z + dz, 3.4);
  parking.settleIn(homeItems(site.terrain.season));
  site.addSpot({ id: 'garage', ...GARAGE_STOP, radius: 3.4, action: { type: 'garage', riding: false, stored: false }, marker: 2.6 });
}

/** Deux jardins publics côte à côte, ouverts sur la rue. */
export function buildSquare({ site }: Pick<Crew, 'site'>): void {
  const soil = { ground: (x: number, z: number) => site.ground(x, z), grove: (x: number, z: number) => site.grove(x, z), season: site.terrain.season };
  const front = SQUARE.z + 4.5;
  for (const item of [...garden('garden', { x: SQUARE.x - 7, z: front, yaw: 0, index: 1 }, soil), ...garden('bandstand', { x: SQUARE.x + 6, z: front, yaw: 0, index: 2 }, soil)]) {
    site.sectors.plan(item);
    site.taken.add(item.x, item.z, 1.6);
  }
}

export function buildEsplanade({ site }: Pick<Crew, 'site'>): void {
  const { z } = ESPLANADE;
  for (const s of [-1, 1]) {
    for (const dz of [-8, 8]) {
      const [x, bz] = [s * 11, z + dz];
      site.solid(flowerbed(9, 10), 'flowerbed', x, bz, 0, LARGE);
      site.scatter(TREES[2], 'tree:2', [-2.6, 2.6].map((k) => ({ x: x + s, z: bz + k, y: 0.45, yaw: k, scale: 0.85 })), { ...TREE, solid: [0.6, 3], hides: [1.4, 3.8] });
      site.sow(HYDRANGEA_RECIPE, [-3.6, -1.8, 0, 1.8, 3.6].map((k) => ({ x: x - s * 3.2, z: bz + k, y: 0.45, yaw: k })));
    }
    site.scatter(BENCH, 'bench', [{ x: s * 5.4, z: z - 11, yaw: -s * (Math.PI / 2) }, { x: s * 5.4, z: z + 5, yaw: -s * (Math.PI / 2) }], { ...PROP, solid: true });
  }
}

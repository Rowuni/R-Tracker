import { Actor } from '../../core/actor';
import { hash } from '../../core/model';
import { HATS, critter } from '../../models/characters';
import { BENCH, CAMPFIRE, CRATE, FENCE, LILY, LOG, REEDS, TENT } from '../../models/nature';
import { PARK, POND, WATER_LEVEL } from '../layout';
import { BUSH_RECIPE, FLOWER_RECIPES, LEAF, PALM_RECIPE, PROP, ROCK_RECIPE, TREE_RECIPES, TUFT_RECIPE } from '../recipes';
import { SECTOR, type Item, type Placed } from '../sectors';
import { SPRING, sandy } from '../terrain';
import type { Crew } from './crew';
import type { Site } from './site';

/** Côté d'une maille : au plus une plante par maille, à un endroit tiré au sort. */
const LATTICE = 5.2;

export function buildCamp({ site, machinery, lamps }: Pick<Crew, 'site' | 'machinery' | 'lamps'>): void {
  const { x, z } = site.layout.camp;
  const down = (p: Placed): Placed => ({ ...p, y: site.height(p.x, p.z) });
  site.scatter(TENT, 'tent', [{ x: x - 6, z: z - 2, yaw: 1.1 }, { x: x + 0.5, z: z - 5.5, yaw: -0.1 }, { x: x + 6.5, z: z - 1.5, yaw: -1.2 }].map(down), { ...PROP, solid: true });
  site.scatter(LOG, 'log', [{ x: x - 2.8, z: z + 0.4, yaw: 1.3 }, { x: x + 2.9, z: z + 0.6, yaw: -1.3 }, { x, z: z + 3, yaw: 0 }].map(down), { ...PROP, solid: true });
  site.scatter(CRATE, 'crate', [{ x: x + 8.8, z: z + 2.4, yaw: 0.3 }, { x: x - 8.8, z: z + 1.6, yaw: 0.1 }].map(down), { ...PROP, solid: true });
  const y = site.height(x, z);
  site.solid(CAMPFIRE, 'fire', x, z, 0, PROP, y);
  machinery.chimneys.push([x, y + 1.4, z]);
  lamps.post({ x, z });
}

export function buildPark({ site, villagers, machinery }: Pick<Crew, 'site' | 'villagers' | 'machinery'>): void {
  const frozen = site.terrain.season === 'winter';
  const { x, z, r } = POND;
  site.scatter(REEDS, 'reeds', [0.4, 1.1, 2.6, 3.9, 5.2].map((a) => ({ x: x + Math.cos(a) * (r - 0.6), z: z + Math.sin(a) * (r - 1.4), yaw: a, y: -0.6 })), LEAF);
  if (!frozen) site.scatter(LILY, 'lily', [[-2, 1.5], [1.5, -3], [3, 2.4], [-3.4, -1.6]].map(([dx, dz]) => ({ x: x + dx, z: z + dz, y: WATER_LEVEL, yaw: dx })));
  // Le vieux raton laveur prend son bain, une mandarine sur la tête.
  const sage = new Actor(site.kit, critter('raccoon'), 'raccoon', 5);
  const mandarin = site.kit.object(HATS.mandarin, { voxel: 0.0625, sheltered: true }, 'hat:mandarin');
  mandarin.position.set(0, 0.62, 0);
  sage.bone('head').add(mandarin);
  const [sx, sz] = [SPRING.x, SPRING.z];
  // Tout autour, la glace ; lui reste dans sa source chaude, qui fume.
  if (frozen) machinery.chimneys.push([sx - 0.9, WATER_LEVEL, sz + 0.8], [sx + 1, WATER_LEVEL, sz - 0.7]);
  sage.root.position.set(sx, WATER_LEVEL - 0.34, sz);
  sage.root.rotation.y = 2;
  sage.root.scale.setScalar(1.25);
  site.root.add(sage.root);
  villagers.sage = sage;
  site.addSpot({ id: 'npc-sage', x: sx, z: sz, y: WATER_LEVEL, radius: 4.8, action: { type: 'talk', npc: 'sage' }, marker: 2, face: { x: sx, y: 0.3, z: sz } });
  site.scatter(BENCH, 'bench', [{ x: x + 11.4, z: z - 2, yaw: -Math.PI / 2 }, { x: x - 2, z: z - 11, yaw: 0 }], { ...PROP, solid: true });
  const [north, west, east] = [PARK.z - PARK.d / 2, PARK.x - PARK.w / 2, PARK.x + PARK.w / 2];
  const fence: Placed[] = [];
  for (let fx = west + 0.8; fx < east; fx += 1.6) if (Math.abs(fx - PARK.x) > 2.6) fence.push({ x: fx, z: north + 0.4 });
  site.scatter(FENCE, 'fence', fence, { ...PROP, solid: true });
}

/** Arbres, buissons et fleurs d'un secteur : toujours les mêmes, quel que soit le moment où on y arrive. */
export function wild(site: Site, x0: number, z0: number): Item[] {
  const { lab } = site.layout;
  if (lab && x0 + SECTOR > lab.ground.x - lab.ground.w / 2) return [];
  const items: Item[] = [];
  for (let i = Math.floor(x0 / LATTICE) - 1; i * LATTICE < x0 + SECTOR; i++) {
    for (let j = Math.floor(z0 / LATTICE) - 1; j * LATTICE < z0 + SECTOR; j++) {
      const x = i * LATTICE + hash(i, j) * LATTICE * 0.8;
      const z = j * LATTICE + hash(j, i, 3) * LATTICE * 0.8;
      if (x >= x0 && x < x0 + SECTOR && z >= z0 && z < z0 + SECTOR) items.push(...plantAt(site, x, z));
    }
  }
  return items;
}

/** Ce qui pousse là : rien près de l'eau ou des maisons, des palmiers sur le sable, des bois dans la campagne. */
function plantAt(site: Site, x: number, z: number): Item[] {
  const { terrain } = site;
  if (terrain.shore(x, z) > -3) return [];
  const draw = hash(x, z);
  const y = terrain.height(x, z);
  const place = { x, z, y, yaw: draw * 40, scale: 0.8 + hash(z, x) * 0.6 };
  if (sandy(terrain, x, z)) {
    if (draw < 0.12 && site.free(x, z, 3) && y > WATER_LEVEL + 0.4) return [{ ...place, recipe: PALM_RECIPE }];
    return draw > 0.93 && site.free(x, z, 2) ? [{ ...place, recipe: ROCK_RECIPE }] : [];
  }
  if (!site.free(x, z, 1.4)) return [];
  const remote = terrain.outskirts(x, z) > 2;
  if (draw < (remote ? 0.52 : 0.24)) return [{ ...place, recipe: TREE_RECIPES[remote ? forest(site, x, z, y) : site.grove(x, z)] }];
  // L'automne, un buisson sur deux a disparu : roux, ils prendraient toute la place.
  if (draw < 0.6) return terrain.season === 'autumn' && hash(x, z, 23) < 0.5 ? [] : [{ ...place, recipe: BUSH_RECIPE }];
  if (draw < 0.64) return [{ ...place, recipe: ROCK_RECIPE }];
  if (draw < 0.78) return [{ ...place, recipe: TUFT_RECIPE }];
  if (draw >= 0.95) return [];
  const recipe = FLOWER_RECIPES[Math.floor(hash(x) * 2.99)];
  return [place, { ...place, x: x + 0.7, z: z + 0.4 }, { ...place, x: x - 0.3, z: z + 0.8 }].map((flower) => ({ ...flower, recipe }));
}

/** Dans la campagne, des bois de feuillus et de sapins. */
function forest({ terrain, layout }: Site, x: number, z: number, y: number): number {
  const pines = y - terrain.relief(x, z) > 2.4 || hash(Math.floor(x / 38), Math.floor(z / 38), 9) < 0.5;
  if (pines) return 1;
  return x < layout.bridge.x ? 3 : 0;
}

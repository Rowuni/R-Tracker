import { hash } from '../../core/model';
import { BENCH, BOLLARD, BUOY, KIOSK, PALM, WHEEL, WHEEL_RIM, WHEEL_STAND, beachParasol, cabin, gondola, sailboat, towel } from '../../models/nature';
import { beachItems } from '../beach';
import { DECK_TOP, MARINA, PIER_HEAD, WATER_LEVEL } from '../layout';
import { FROND, LARGE, PROP } from '../recipes';
import type { Placed } from '../sectors';
import type { Crew } from './crew';
import type { Machinery } from './machinery';
import type { Site } from './site';

export function buildPromenade({ site, machinery }: Pick<Crew, 'site' | 'machinery'>): void {
  site.solid(KIOSK, 'kiosk', 13, 75.4, Math.PI);
  site.scatter(PALM, 'palm', [-21, -14, -7, 7.5, 21, 28].map((x) => ({ x, z: 70.6, yaw: x, scale: 1.25 })), { ...FROND, solid: [0.55, 3] });
  site.scatter(BENCH, 'bench', [-17.5, -10.5, 24.5].map((x) => ({ x, z: 76.6 })), { ...PROP, solid: true });
  const edge = (from: number, to: number, z: number) => Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => ({ x: from + i * 4, z }));
  site.scatter(BOLLARD, 'bollard', [...edge(-22, -6, 78.4), ...edge(6, 14, 78.4), ...edge(22, 30, 78.4), ...edge(37, 89, 87.3)], { ...PROP, solid: true });

  raiseWheel(site, machinery);
  for (const [i, [bx, bz]] of [[14.8, 84], [14.8, 92], [21.2, 87], [21.2, 95.2]].entries()) machinery.moor(sailboat([0xd9655b, 0x2f5fa8, 0x2f9e8f, 0xf2842b][i]), `sail:${i}`, bx, bz, bx < MARINA[0].x ? 0 : Math.PI, PROP);
  site.scatter(BUOY, 'buoy', [[-34, 90], [38, 104], [-46, 93], [10, 122]].map(([bx, bz]) => ({ x: bx, z: bz, y: WATER_LEVEL })));
}

/** La grande roue, au bout de la jetée. */
function raiseWheel(site: Site, machinery: Machinery): void {
  const { x, z } = PIER_HEAD;
  site.solid(WHEEL_STAND, 'wheel-stand', x, z, 0, LARGE, DECK_TOP);
  const rim = site.put(WHEEL_RIM, x, z, 0, LARGE, 'wheel', DECK_TOP + WHEEL.hub);
  const cabins = Array.from({ length: WHEEL.cabins }, (_, i) => site.put(gondola([0xd9655b, 0x4a8fbf, 0xf2b632, 0x5f9d6f][i % 4]), x, z, 0, PROP, `gondola:${i % 4}`));
  machinery.wheel = { rim, cabins };
  site.screens.add({ x, z, hx: 6.5, hz: 1, bottom: 0, top: 14, show: (opacity, order) => [rim, ...cabins].forEach((object) => site.kit.fade(object, opacity, order)) });
}

export function buildBeach({ site }: Pick<Crew, 'site'>): void {
  const { season } = site.terrain;
  const colors = [0x4a8fbf, 0xf2a03d, 0xd9655b, 0x2f9e8f];
  colors.forEach((color, i) => {
    site.scatter(cabin(color), `cabin:${i}`, [{ x: -43.5 - i * 3.3, z: 70.4 }], { ...LARGE, solid: true });
    // On ne bronze que l'été ; au printemps et en automne, il reste deux parasols.
    if (season === 'winter' || (season !== 'summer' && i % 2 === 1)) return;
    // Le sable descend par marches : chaque parasol et sa serviette tiennent sur une seule.
    const x = -33 - i * 11;
    const depths = Array.from({ length: 11 }, (_, n) => 73.5 + ((n + Math.floor(hash(i, 0) * 11)) % 11) * 0.5);
    const z = depths.find((d) => site.level(x + 0.4, d, 1.6, 1.1) !== null);
    const places: Placed[] = z === undefined ? [] : [{ x, z, y: site.height(x, z) }];
    site.scatter(beachParasol(color), `beach-parasol:${i}`, places, { ...PROP, solid: [0.3, 2] });
    site.scatter(towel(color), `towel:${i}`, places.map((p) => ({ ...p, x: p.x + 1.1 })), { voxel: 0.0625, shadow: false });
  });
  site.scatter(PALM, 'palm', [-27, -33.5, -65.5, -72].map((x) => ({ x, z: 69.8, yaw: x, scale: 1.3 })), { ...FROND, solid: [0.55, 3] });
  for (const item of beachItems(site.layout.town, { level: (x, z, hx, hz) => site.level(x, z, hx, hz) }, season)) {
    site.sectors.plan(item);
    site.taken.add(item.x, item.z, 1.6);
  }
}

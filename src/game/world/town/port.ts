import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { Actor } from '../../core/actor';
import { iconModel, iconOffset, iconOn } from '../../core/bitmap';
import { box, pair } from '../../core/model';
import { critter } from '../../models/characters';
import { frame } from '../../models/furniture';
import { BARREL, CARGO, CRANE, CRATE, LIGHTHOUSE, WAREHOUSE, containers } from '../../models/nature';
import { DECK_TOP, LIGHTHOUSE_AT } from '../layout';
import { LARGE, PROP } from '../recipes';
import type { Spot } from '../zone';
import type { Crew } from './crew';
import type { Machinery } from './machinery';
import type { Site } from './site';

export function buildPort(crew: Crew): void {
  const { site, machinery } = crew;
  machinery.moor(CARGO, 'cargo', 66, 92.8, 0, LARGE, 0.5);
  const crane = (x: number) => {
    const group = site.solid(CRANE, 'crane', x, 83.8, 0, LARGE);
    site.screens.add({ x, z: 86, hx: 3.6, hz: 9, bottom: 4, top: 14, show: (opacity, order) => site.kit.fade(group, opacity, order) });
  };
  crane(58);
  crane(75);
  const warehouse = site.solid(WAREHOUSE, 'warehouse', 89, 77.5, 0, LARGE);
  site.screens.add({ x: 89, z: 77.5, hx: 7, hz: 4.5, bottom: 0, top: 7, show: (opacity, order) => site.kit.fade(warehouse, opacity, order) });
  const stacks: readonly [number, readonly (readonly number[])[]][] = [[55, [[0, 2], [1], [3, 5], [4, 0], [2]]], [73, [[1, 3], [5, 2], [0], [4, 1]]]];
  for (const [i, [x, kinds]] of stacks.entries()) {
    const group = site.solid(containers(kinds), `containers:${i}`, x, 73.4, 0, LARGE);
    site.screens.add({ x, z: 73.4, hx: kinds.length * 1.4, hz: 3, bottom: 0, top: 5, show: (opacity, order) => site.kit.fade(group, opacity, order) });
  }
  const lighthouse = site.solid(LIGHTHOUSE, 'lighthouse', LIGHTHOUSE_AT.x, LIGHTHOUSE_AT.z, Math.PI, LARGE);
  site.screens.add({ ...LIGHTHOUSE_AT, hx: 2.2, hz: 2.2, bottom: 0, top: 14, show: (opacity, order) => site.kit.fade(lighthouse, opacity, order) });
  lightBeam(site, machinery);
  const crates = [[48.5, 79.5], [49.6, 79.8], [48.8, 80.8], [66, 80.2], [67.1, 80.4], [82, 83.5]].map(([x, z], i) => ({ x, z, yaw: i % 2 ? 0.12 : 0 }));
  site.scatter(CRATE, 'crate', [...crates, { x: 49, z: 80.1, y: 1, yaw: 0.3 }], { ...PROP, solid: true });
  site.scatter(BARREL, 'barrel', [[52, 81.5], [52.9, 82.1], [84.6, 84.6], [35.6, 86.4]].map(([x, z]) => ({ x, z })), { ...PROP, solid: true });
  hangBoard(site, machinery);
  dropAnchor(site, machinery);
  settleCaptain(crew);
}

/** Les deux faisceaux du phare. */
function lightBeam(site: Site, machinery: Machinery): void {
  const beam = new Group();
  beam.position.set(LIGHTHOUSE_AT.x, 12.6, LIGHTHOUSE_AT.z);
  for (const s of [1, -1]) {
    const ray = new Mesh(new BoxGeometry(34, 0.5, 1.6).translate(17 * s, 0, 0), new MeshLambertMaterial({ color: 0xfff1c4, emissive: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false }));
    site.owned.push(ray.geometry);
    beam.add(ray);
  }
  site.root.add(beam);
  machinery.beam = beam;
}

/** Le capitaine, sur le quai. */
function settleCaptain({ site, villagers }: Crew): void {
  const captain = new Actor(site.kit, critter('otter'), 'otter', 3);
  const [cx, cz] = [41.6, 76.6];
  captain.root.position.set(cx, DECK_TOP, cz);
  captain.root.rotation.y = -0.6;
  site.colliders.add(cx, cz, 0.7, 0.7, 1.4);
  const spot: Spot = { id: 'npc-port', x: cx, z: cz, y: DECK_TOP, radius: 2.8, action: { type: 'talk', npc: 'port' }, marker: 1.9 };
  villagers.post(captain, spot);
}

/** Tableau de chargement : importer et exporter. */
function hangBoard(site: Site, machinery: Machinery): void {
  const sheet = { width: 3.84, height: 2.4, base: 1.1, x: 44.2, z: 82 };
  site.solid([
    ...frame(sheet.width, sheet.height, sheet.base, 0x2f5fa8), ...pair(box(1.6, 0, 0, 0.2, 1, 0.2, 0x7a5236)),
    ...iconOn('import', 0.125, -0.9, 1.7, 0.16),
    ...[0, 1, 2, 3].map((i) => box(0.95, 2.9 - i * 0.4, 0.12, 1.2, 0.14, 0.06, i ? 0xb9bfca : 0x2f5fa8)),
  ], 'import-board', sheet.x, sheet.z, -Math.PI / 2, { voxel: 0.0625 }, DECK_TOP);
  site.addSpot({
    id: 'cargo', x: sheet.x - 1.8, z: sheet.z, y: DECK_TOP, radius: 2, action: { type: 'panel', panel: 'import' }, marker: 4.1,
    surface: { x: sheet.x - 0.32, y: DECK_TOP + sheet.base + sheet.height / 2, z: sheet.z, width: sheet.width, height: sheet.height, yaw: -Math.PI / 2 },
  });
  machinery.pad(sheet.x - 1.8, sheet.z, 0, 0.14);
}

/** Une grande ancre annonce le port depuis le boulevard. */
function dropAnchor(site: Site, machinery: Machinery): void {
  const anchor = site.kit.object(iconModel('port', 0.25), LARGE);
  anchor.position.set(38 + iconOffset('port', 0.25), 0.7, 71);
  site.root.add(anchor);
  machinery.emblems.push({ object: anchor, y: 0.7, motion: 'sway' });
  site.solid([box(0, 0, 0, 2.5, 0.6, 1.5, 0xb8b1a4)], 'anchor-base', 38, 71, 0, LARGE);
}

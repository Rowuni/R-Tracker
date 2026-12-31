import { Group, Vector3 } from 'three';
import { iconModel, iconOffset, iconSize, type IconId } from '../../core/bitmap';
import { box } from '../../core/model';
import type { Building } from '../../models/building-parts';
import { MAILBOX } from '../../models/nature';
import { serviceBuilding } from '../../models/services';
import { SERVICE_SITES, doorstep, type ServiceSite } from '../layout';
import { PROP } from '../recipes';
import type { Crew } from './crew';
import type { Machinery } from './machinery';
import { BUILDING, LANDMARK, type Site } from './site';

export function buildServices(crew: Pick<Crew, 'site' | 'machinery'>): void {
  raiseServices(crew, SERVICE_SITES, 'door');
  const home = SERVICE_SITES.find((s) => s.id === 'home')!;
  crew.site.solid(MAILBOX, 'mailbox', home.x - 3.4, home.z - 2.6, home.yaw);
}

export function raiseServices({ site, machinery }: Pick<Crew, 'site' | 'machinery'>, sites: readonly ServiceSite[], prefix: string): void {
  for (const place of sites) {
    const { id, x, z, yaw } = place;
    const building = serviceBuilding(id);
    const group = erect(site, building, place);
    hang(site, group, id, building.sign.y, building.sign.z);
    if (building.emblem) {
      const { model, y, z: depth, motion } = building.emblem;
      const object = site.kit.object(model, BUILDING);
      object.position.set(0, y, depth);
      group.add(object);
      machinery.emblems.push({ object, y, motion });
    }
    if (building.chimney) {
      const { x: sx, y: sy, z: sz } = new Vector3(...building.chimney).applyMatrix4(group.matrix);
      machinery.chimneys.push([sx, sy, sz]);
    }
    if (id === 'hall') addClock(site, machinery, group);
    const door = doorstep(x, z, yaw, building.porch ?? 1.7);
    site.addSpot({ id: `${prefix}-${id}`, ...door, radius: 2.4, action: { type: 'enter', place: { service: id } }, marker: 2.9 });
    machinery.pad(door.x, door.z, yaw);
  }
}

/** Dresse un bâtiment public : son volume, ses obstacles et son écran transparent. */
function erect(site: Site, building: Building, { x, z, yaw }: ServiceSite): Group {
  const { x: cx, z: cz } = doorstep(x, z, yaw, -building.depth / 2);
  const parts = site.colliders.addFootings(site.kit.footings(building.model, LANDMARK, building.key), cx, cz, yaw);
  const group = site.fixed(building.model, building.key, cx, cz, yaw, LANDMARK);
  site.screens.add({ parts, x: cx, z: cz, hx: building.width / 2, hz: building.depth / 2, yaw, bottom: 0, top: building.height, show: (opacity, order) => site.kit.fade(group, opacity, order) });
  return group;
}

/** Enseigne sans un mot : l'icône du lieu en relief, au-dessus de la porte. */
function hang(site: Site, group: Group, icon: IconId, y: number, z: number): void {
  const object = site.kit.object([
    box(0, -0.25, -0.125, 2.75, 2.5, 0.25, 0x2b3347), box(0, 0, 0, 2.25, 2, 0.25, 0xf5ead2),
  ], PROP, 'sign');
  object.position.set(0, y, z);
  const voxel = 0.1875;
  const relief = site.kit.object(iconModel(icon, voxel, { depth: 1 }), { voxel }, `sign:${icon}`);
  relief.position.set(iconOffset(icon, voxel), 1 - (iconSize(icon).height * voxel) / 2, 0.16);
  object.add(relief);
  group.add(object);
}

/** Les aiguilles de la mairie donnent l'heure de la ville. */
function addClock(site: Site, machinery: Machinery, group: Group): void {
  for (let i = 0; i < 4; i++) {
    const face = new Group();
    face.position.set(0, 10.4, -0.5);
    face.rotation.y = (i * Math.PI) / 2;
    const center = new Group();
    center.position.z = 2.05;
    for (const [length, width, perHour] of [[0.62, 0.22, 1 / 12], [0.95, 0.14, 1]]) {
      const hand = site.kit.object([box(0, -0.1, 0, width, length + 0.1, 0.1, 0x32313f)], { voxel: 0.0625 });
      center.add(hand);
      machinery.hands.push({ object: hand, perHour });
    }
    face.add(center);
    group.add(face);
  }
}

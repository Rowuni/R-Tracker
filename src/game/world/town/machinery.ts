import { Mesh, type MeshLambertMaterial as Lambert, type Object3D } from 'three';
import type { KitOptions } from '../../core/kit';
import type { Model } from '../../core/model';
import type { Point } from '../../core/nav';
import { PAD } from '../../models/furniture';
import { WHEEL } from '../../models/nature';
import { WATER_LEVEL } from '../layout';
import type { Site } from './site';

type Chimney = readonly [x: number, y: number, z: number];

/** Secondes entre deux bouffées de fumée, et distance où on les voit. */
const [PUFF, SMOKY] = [0.4, 90];

/** Le décor qui bouge tout seul : enseignes, horloge, bateaux, phare, grande roue et fumées. */
export class Machinery {
  private readonly site: Site;
/** Heure de la ville, pour l'horloge de la mairie. */
  hour = 10;
  readonly emblems: { object: Object3D; y: number; motion: 'bob' | 'sway' | 'spin' }[] = [];
  readonly hands: { object: Object3D; perHour: number }[] = [];
  private readonly pads: Object3D[] = [];
  private readonly floating: { object: Object3D; y: number }[] = [];
  beam: Object3D | null = null;
  wheel: { rim: Object3D; cabins: Object3D[] } | null = null;
  private smokeIn = 0;
  readonly chimneys: Chimney[] = [];

  constructor(site: Site) {
    this.site = site;
  }

  pad(x: number, z: number, yaw = 0, y = 0.08): void {
    const pad = this.site.put(PAD, x, z, yaw, { voxel: 0.0625 }, 'pad', y);
    pad.scale.setScalar(1.5);
    this.pads.push(pad);
  }

  /** Bateau à flot : il monte et descend doucement. */
  moor(model: Model, key: string, x: number, z: number, yaw: number, options: KitOptions, lift = 0.3): void {
    const y = WATER_LEVEL + lift;
    const object = this.site.solid(model, key, x, z, yaw, options, y);
    object.matrixAutoUpdate = true;
    this.floating.push({ object, y });
  }

  /** `mouths` : les cheminées des entreprises, en plus de celles de la ville. */
  update(dt: number, time: number, player: Point, mouths: () => Iterable<Chimney>): void {
    this.swing(time);
    for (const { object, perHour } of this.hands) object.rotation.z = -this.hour * perHour * Math.PI * 2;
    this.pads.forEach((pad, i) => pad.scale.setScalar(1.5 + Math.sin(time * 2.4 + i) * 0.1));
    for (const { object, y } of this.floating) {
      object.position.y = y + Math.sin(time * 0.8) * 0.12;
      object.rotation.z = Math.sin(time * 0.6) * 0.012;
    }
    this.sweep(time);
    this.turnWheel(time);
    this.smokeIn -= dt;
    if (this.smokeIn >= 0) return;
    this.smokeIn = PUFF;
    for (const list of [this.chimneys, mouths()]) for (const [x, y, z] of list) if (Math.hypot(x - player.x, z - player.z) < SMOKY) this.site.effects.smoke(x, y, z);
  }

  private swing(time: number): void {
    this.emblems.forEach(({ object, y, motion }, i) => {
      if (motion === 'spin') object.rotation.z = time * 0.35;
      else if (motion === 'sway') object.rotation.y = Math.sin(time * 0.9 + i) * 0.22;
      else object.position.y = y + (1 + Math.sin(time * 1.2 + i)) * 0.14;
    });
  }

  /** Le faisceau du phare, la nuit seulement. */
  private sweep(time: number): void {
    const { beam, site: { kit } } = this;
    if (!beam) return;
    const night = kit.night.value;
    beam.rotation.y = time * 0.5;
    beam.children.forEach((ray) => { ((ray as Mesh).material as Lambert).opacity = night * 0.16; });
    beam.visible = night > 0.05;
  }

  private turnWheel(time: number): void {
    if (!this.wheel) return;
    const { rim, cabins } = this.wheel;
    rim.rotation.z = time * 0.09;
    cabins.forEach((object, i) => {
      const a = time * 0.09 + (i / cabins.length) * Math.PI * 2;
      object.position.set(rim.position.x + Math.cos(a) * WHEEL.radius, rim.position.y + Math.sin(a) * WHEEL.radius, rim.position.z);
    });
  }
}

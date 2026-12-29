import { Group, type Object3D } from 'three';
import type { Rig } from '../models/characters';
import { MOCHI_VOXEL } from '../models/mochi';
import type { Kit } from './kit';

export interface Pose {
  /** Vitesse au sol, en m/s. */
  speed: number;
  swimming?: boolean;
  airborne?: boolean;
  talking?: boolean;
  /** Pressé de s'asseoir : il regarde une page. */
  attentive?: boolean;
  /** Au volant : assis, la queue rentrée. */
  driving?: boolean;
}

const CHARACTER_VOXEL = 0.0625;

/** Personnage articulé : les membres bougent selon la vitesse, sans animation enregistrée. */
export class Actor {
  readonly root = new Group();
  private readonly bones = new Map<string, Object3D>();
  private readonly rest = new Map<string, readonly [number, number, number]>();
  private readonly holder = new Group();
  private phase = 0;
  private readonly offset: number;
  private readonly quadruped: boolean;
  private still = 0;
  /** 0 : debout, 1 : assis. */
  private sit = 0;

  constructor(kit: Kit, rig: Rig, key: string, offset = 0, voxel = key === 'mochi' ? MOCHI_VOXEL : CHARACTER_VOXEL) {
    this.offset = offset;
    this.quadruped = 'legFL' in rig;
    this.root.add(this.holder);
    for (const [name, part] of Object.entries(rig)) {
      const bone = kit.object(part.model, { voxel }, `rig:${key}:${name}`);
      bone.position.set(...part.pivot);
      // Un cheveu d'écart entre les parties : sinon leurs faces se confondent et clignotent.
      bone.scale.setScalar(1 + this.bones.size * 0.004);
      this.rest.set(name, part.pivot);
      this.bones.set(name, bone);
      (part.parent ? this.bones.get(part.parent)! : this.holder).add(bone);
    }
  }

  bone(name: string): Object3D {
    return this.bones.get(name)!;
  }

  update(dt: number, time: number, { speed, swimming = false, airborne = false, talking = false, attentive = false, driving = false }: Pose): void {
    const t = time + this.offset;
    this.phase += dt * (swimming ? 5 : 4 + speed * 1.35) * (speed > 0.1 || swimming ? 1 : 0);
    const moving = Math.min(1, speed / 3);
    const swing = Math.sin(this.phase * 2) * 0.75 * moving;
    const set = (name: string, x: number, y = 0, z = 0) => this.bones.get(name)?.rotation.set(x, y, z);

    if (this.quadruped) {
      if (airborne) {
        set('legFL', -0.8); set('legFR', -0.6); set('legBL', 0.8); set('legBR', 0.6);
      } else if (swimming) {
        const paddle = Math.sin(this.phase * 2) * 0.7;
        set('legFL', paddle); set('legFR', -paddle); set('legBL', -paddle); set('legBR', paddle);
      } else {
        set('legFL', swing); set('legFR', -swing); set('legBL', -swing - this.sit * 1.35); set('legBR', swing - this.sit * 1.35);
      }
      if (this.bones.has('tail')) this.foxTail(dt, t, speed, airborne || swimming, attentive, driving);
      // Oreilles qui frémissent de temps en temps
      const twitch = Math.sin(t * 0.9) > 0.93 ? Math.sin(t * 40) * 0.4 : 0;
      set('earL', 0, 0, twitch); set('earR', 0, 0, -twitch * 0.6);
    } else {
      set('legL', swing); set('legR', -swing);
      const wave = talking ? Math.sin(t * 7) * 0.5 : 0;
      set('armL', -swing * 0.8, 0, 0.15 + (talking ? 0.5 + wave : 0));
      set('armR', swing * 0.8, 0, -0.15);
    }
    const bounce = Math.abs(Math.sin(this.phase * 2)) * 0.07 * moving;
    const breath = Math.sin(t * 2.1) * 0.012;
    this.holder.position.y = swimming ? Math.sin(t * 2.2) * 0.05 : bounce;
    this.holder.rotation.set(airborne ? -0.12 : 0, 0, Math.sin(this.phase * 2) * 0.05 * moving);
    this.holder.scale.set(1 - breath, 1 + breath, 1 - breath);
    const head = this.bones.get('head');
    const rest = this.rest.get('head');
    if (head && rest) {
      head.position.set(rest[0], rest[1] + Math.sin(t * 2.1 + 0.6) * 0.012 + this.sit * 0.13, rest[2] - this.sit * 0.16);
      const curious = moving < 0.1 ? Math.sin(t * 0.55) * Math.max(0, Math.sin(t * 0.23)) * 0.45 : 0;
      head.rotation.set(Math.sin(this.phase * 2 + 0.5) * 0.06 * moving + (talking ? Math.sin(t * 9) * 0.07 : 0) - (swimming ? 0.18 : 0), curious, this.sit * Math.sin(t * 0.7) * Math.max(0, Math.sin(t * 0.31)) * 0.4);
    }
  }

  /** La queue suit la marche ; au repos, le renard s'assoit, et l'enroule autour de lui. */
  private foxTail(dt: number, t: number, speed: number, busy: boolean, attentive: boolean, driving: boolean): void {
    for (const name of ['tail', 'legBL', 'legBR']) this.bones.get(name)!.visible = !driving;
    this.still = speed < 0.1 && !busy ? this.still + dt : 0;
    const wanted = driving || this.still > (attentive ? 0.2 : 3.5) ? 1 : 0;
    this.sit += (wanted - this.sit) * Math.min(1, dt * (wanted ? 4 : 12));
    const s = this.sit;
    const shift = (name: string, y: number, z: number) => {
      const rest = this.rest.get(name)!;
      this.bones.get(name)!.position.set(rest[0], rest[1] + y * s, rest[2] + z * s);
    };
    shift('body', -0.21, 0.02);
    this.bones.get('body')!.rotation.x = -0.52 * s;
    if (driving) {
      // Bien droit dans son siège : seuls la tête et le col dépassent du toit.
      const [x, y, z] = this.rest.get('body')!;
      this.bones.get('body')!.position.set(x, y - 0.3, z + 0.62);
      this.bones.get('body')!.rotation.x = -1.25;
    }
    shift('legBL', -0.28, 0.1); shift('legBR', -0.28, 0.1);
    shift('legFL', 0, -0.06); shift('legFR', 0, -0.06);
    const run = Math.min(1, speed / 6);
    const sway = Math.sin(t * (2 + run * 8)) * (0.34 - run * 0.1);
    this.bones.get('tail')!.rotation.set(0.42 - run * 0.3 + s * 0.2, sway + s * 0.75, 0);
    this.bones.get('tailTip')!.rotation.set(0.3 + s * 0.12, sway * 0.9 + s * 0.8, 0);
  }
}

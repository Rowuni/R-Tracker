import { MathUtils, type Group } from 'three';
import type { Point } from '../core/nav';
import { turnBetween } from '../core/shot';
import { BUS } from '../models/bus';
import { ARRIVING, LEAVING, busAlong, doorAt, headingAt, laneAt, waitingAt, type BusStop, type Timing } from '../world/buses';
import type { CameraRig } from './camera-rig';
import type { Curtain } from './curtain';
import type { Ducklings } from './ducklings';
import type { Fox } from './fox';
import type { Guide } from './guide';
import type { Scenery } from './scenery';
import { WALK } from './walking';

/** On monte à un arrêt, le rideau tombe, et l'on descend à un autre. */
interface Trip {
  from: BusStop;
  to: BusStop;
  leg: 'leave' | 'arrive';
  /** Secondes depuis le début de cette partie du trajet. */
  time: number;
  bus: Group;
  /** Où se tenait le renard avant de monter. */
  start: Point;
  aboard: boolean;
  /** Le renard est descendu : on joue, et le bus finit de s'éloigner. */
  over: boolean;
}

interface Crew {
  fox: Fox;
  scenery: Scenery;
  rig: CameraRig;
  curtain: Curtain;
  guide: Guide;
  ducklings: Ducklings;
  /** Vrai quand le quartier où l'on arrive est bâti. */
  ready: () => boolean;
}

/** Un trajet en bus, de l'arrêt où l'on monte à celui où l'on descend. */
export class BusTrip {
  private readonly crew: Crew;
  private trip: Trip | null = null;

  constructor(crew: Crew) {
    this.crew = crew;
  }

  /** Dans le bus, ou en train d'y monter ou d'en descendre. */
  get busy(): boolean {
    return this.trip !== null && !this.trip.over;
  }

  get aboard(): boolean {
    return this.trip?.aboard === true;
  }

  start(from: BusStop, to: BusStop): void {
    const { fox, scenery: { kit, scene }, rig } = this.crew;
    this.end();
    const bus = kit.object(BUS, { voxel: 0.125, sheltered: true }, 'bus');
    scene.add(bus);
    this.trip = { from, to, leg: 'leave', time: 0, bus, start: { x: fox.position.x, z: fox.position.z }, aboard: false, over: false };
    fox.halt();
    rig.film(from);
    this.update(0);
  }

  /** Pressé : passe la fin de l'animation. */
  hurry(): void {
    const { trip } = this;
    if (!trip || this.crew.curtain.closed) return;
    if (trip.leg === 'leave') this.cross(trip);
    else trip.time = Math.max(trip.time, ARRIVING.come + ARRIVING.wait);
  }

  end(): void {
    if (!this.trip) return;
    const { scenery: { scene, audio }, rig } = this.crew;
    scene.remove(this.trip.bus);
    this.trip = null;
    rig.endFilm();
    audio.engine(null);
  }

  update(dt: number): void {
    const { trip, crew: { curtain } } = this;
    if (!trip) return;
    const leaving = trip.leg === 'leave';
    // Derrière le rideau, le bus attend que la ville soit prête.
    if (leaving || !curtain.closed) trip.time += dt;
    const [stop, timing] = leaving ? [trip.from, LEAVING] : [trip.to, ARRIVING];
    const { come, wait, go } = timing;
    this.roll(dt, trip, stop, timing);
    if (trip.over) {
      if (trip.time > come + wait + go) this.end();
      return;
    }
    this.walk(dt, trip, stop, MathUtils.clamp((trip.time - come - 0.1) / (wait - 0.35), 0, 1));
    if (leaving && trip.time > come + wait + go * 0.6 && !curtain.closed) this.cross(trip);
    if (!leaving && trip.time >= come + wait) this.alight(trip);
  }

  private roll(dt: number, { bus, time }: Trip, stop: BusStop, timing: Timing): void {
    const { town, audio } = this.crew.scenery;
    const at = laneAt(stop, busAlong(time, timing));
    const pace = dt > 0 ? Math.hypot(at.x - bus.position.x, at.z - bus.position.z) / dt : 0;
    bus.position.set(at.x, town.ground(at.x, at.z), at.z);
    bus.rotation.y = headingAt(stop);
    audio.engine(Math.min(1, pace / 34), false);
  }

  /** Le renard va du trottoir à la porte, ou l'inverse ; `step` : de 0 à 1. */
  private walk(dt: number, trip: Trip, stop: BusStop, step: number): void {
    const { fox, scenery: { town } } = this.crew;
    const p = fox.position;
    const leaving = trip.leg === 'leave';
    const door = doorAt(stop);
    const [a, b] = leaving ? [trip.start, door] : [door, waitingAt(stop)];
    const before = { x: p.x, z: p.z };
    p.x = MathUtils.lerp(a.x, b.x, step);
    p.z = MathUtils.lerp(a.z, b.z, step);
    p.y += (town.ground(p.x, p.z) - p.y) * Math.min(1, dt * 16 || 1);
    const walking = step > 0 && step < 1;
    // Descendu, il se tourne le long du trottoir : la caméra ne finit pas derrière l'abri.
    const wanted = walking ? Math.atan2(b.x - a.x, b.z - a.z) : leaving ? stop.yaw : headingAt(stop);
    fox.heading += turnBetween(fox.heading, wanted) * Math.min(1, dt * 9);
    fox.pace = walking && dt > 0 ? Math.min(WALK, Math.hypot(p.x - before.x, p.z - before.z) / dt) : 0;
    fox.grounded = true;
    fox.swimming = false;
    // Il disparaît sur la marche, avant de traverser la carrosserie.
    this.board(trip, leaving ? step > 0.8 : step < 0.2);
  }

  private board(trip: Trip, aboard: boolean): void {
    if (aboard === trip.aboard) return;
    const { scenery: { audio }, ducklings } = this.crew;
    trip.aboard = aboard;
    audio.play('door');
    if (aboard) ducklings.hide();
    else ducklings.gather();
  }

  private alight(trip: Trip): void {
    const { fox, rig, guide } = this.crew;
    trip.over = true;
    fox.heading = headingAt(trip.to);
    rig.behind();
    guide.refresh();
    rig.film(null);
  }

  /** Le rideau tombe, et se relève à l'autre arrêt. */
  private cross(trip: Trip): void {
    const { fox, scenery: { town }, rig, curtain, guide, ready } = this.crew;
    curtain.fade(() => {
      trip.leg = 'arrive';
      trip.time = 0;
      trip.aboard = true;
      const door = doorAt(trip.to);
      fox.position.set(door.x, town.ground(door.x, door.z), door.z);
      rig.snap();
      guide.refresh();
      rig.film(trip.to);
      rig.glide = 1;
      this.update(0);
    }, ready);
  }
}

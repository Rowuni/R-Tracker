import { Group, MathUtils } from 'three';
import { FULL, SURGE, bikeTop, carBody, drive, turbo, type Motion } from '../core/drive';
import type { Point } from '../core/nav';
import { turnBetween } from '../core/shot';
import { BIKES, CAMARO, CARS, RARES } from '../models/cars';
import { GARAGE_EXIT, GARAGE_SITE, GARAGE_STOP } from '../world/hub/home';
import { WATER_LEVEL, doorstep } from '../world/layout';
import type { CameraRig } from './camera-rig';
import type { Curtain } from './curtain';
import type { Ducklings } from './ducklings';
import type { Fox } from './fox';
import type { Guide } from './guide';
import type { Prompter } from './prompter';
import type { Scenery } from './scenery';
import type { Ride } from './types';

type Car = (typeof CARS)[number];
export type Summoned = 'car' | 'camaro' | 'bike' | 'rare';

interface Crew {
  fox: Fox;
  scenery: Scenery;
  rig: CameraRig;
  curtain: Curtain;
  guide: Guide;
  ducklings: Ducklings;
  prompter: Prompter;
}

const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
/** Les flammes du turbo, de chaque côté de la voiture. */
const EXHAUSTS = [-0.45, 0.45];

/** Au volant ou à vélo : monter, rouler, descendre, et ranger au garage. */
export class Driving {
  private readonly crew: Crew;
  /** Véhicule qui dort au garage. */
  private garage: number | null;
  /** Direction où l'on avance vraiment, qui n'est pas celle du capot sur la glace. */
  private course = 0;
  /** Mètres roulés depuis le dernier cliquetis de la chaîne. */
  private chain = 0;
  /** Voitures rares déjà demandées à la console : la suivante est l'autre. */
  private shownRare = 0;

  constructor(crew: Crew, garage: number | null) {
    this.crew = crew;
    this.garage = garage;
  }

  get stored(): number | null {
    return this.garage;
  }

  hopIn(id: string): void {
    const { fox, scenery: { town, audio, events }, guide, ducklings, prompter } = this.crew;
    const parked = town.unpark(id);
    if (!parked) return;
    const { kind, x, z, yaw } = parked;
    const { bike } = CARS[kind];
    fox.setFlying(false);
    fox.ride = this.assemble(kind);
    fox.position.set(x, town.ground(x, z), z);
    fox.heading = yaw;
    fox.pace = 0;
    fox.halt();
    prompter.clear();
    // En voiture, les canetons montent à l'arrière ; à vélo, ils suivent en volant.
    if (!bike) ducklings.hide();
    audio.play(bike ? 'bell' : 'door');
    this.chain = 0;
    guide.reroute();
    events.onRide(bike ? 'bike' : 'car');
  }

  /** Descend, et laisse le véhicule garé là ; `keep` faux : il est déjà rangé ailleurs. */
  hopOff(aloud = true, keep = true): void {
    const { fox, scenery: { town, scene, audio, events }, guide, ducklings, rig } = this.crew;
    const { ride, position: p, heading } = fox;
    if (!ride) return;
    const car = CARS[ride.kind];
    fox.ride = null;
    scene.remove(ride.root);
    scene.add(fox.actor.root);
    if (keep) town.park({ x: p.x, z: p.z, yaw: heading, kind: ride.kind }, true);
    audio.engine(null);
    guide.reroute();
    if (aloud) audio.play(car.bike ? 'step' : 'door');
    events.onRide(null);
    if (!car.bike) ducklings.gather();
    const free = this.roomBeside(car, p, heading);
    p.x = free.x;
    p.z = free.z;
    rig.settle();
  }

  /** Range le véhicule que l'on conduit, sort celui qui dort au garage, ou échange les deux. */
  useGarage(): void {
    const { fox, scenery: { town, audio, events }, rig, curtain } = this.crew;
    const { garage } = this;
    const { ride } = fox;
    if (!ride && garage === null) return;
    audio.play('open');
    curtain.fade(() => {
      this.hopOff(false, false);
      this.garage = ride?.kind ?? null;
      town.setGarage(this.garage);
      events.onGarage(this.garage);
      const { x, z } = doorstep(GARAGE_STOP.x, GARAGE_STOP.z, GARAGE_SITE.yaw, 0.6);
      fox.position.set(x, 0, z);
      fox.heading = GARAGE_SITE.yaw + Math.PI;
      rig.yaw = GARAGE_SITE.yaw;
      if (garage === null) rig.settle();
      else {
        // Dans la rue, prêt à partir : devant la porte, la caméra se retrouverait dans le garage.
        this.hopIn(town.park({ ...GARAGE_EXIT, kind: garage }, true));
        rig.behind();
      }
      rig.snap();
    });
  }

  /** Fait apparaître un véhicule devant le renard, pour la console. */
  summon(what: Summoned): boolean {
    const { fox: { position: { x, z }, heading, ride }, scenery } = this.crew;
    if (scenery.room || ride) return false;
    const away = what === 'bike' ? 2.6 : 4.5;
    const at = { x: x + Math.sin(heading) * away, z: z + Math.cos(heading) * away };
    scenery.town.park({ ...at, yaw: heading + Math.PI / 2, kind: this.pick(what) }, true);
    scenery.effects.puff(at.x, 0.5, at.z, 0xffffff, 20);
    return true;
  }

  /** Gaz, frein, volant, et des murs qui arrêtent. */
  steer(dt: number, ride: Ride): void {
    const { fox, scenery: { input } } = this.crew;
    const { x: turn, y: gas } = input.read();
    const car = CARS[ride.kind];
    this.tune(dt, ride, car, gas);
    const push = ride.turbo?.on ? car.push * SURGE.push : car.push;
    const next = drive({ heading: fox.heading, speed: ride.speed, steer: ride.steer }, { gas, turn }, { ...car, top: ride.top, push }, dt);
    ride.speed = this.advance(dt, car, next);
    ride.steer = next.steer;
    ride.spin += (ride.speed / car.axle.radius) * dt;
    this.followRoad(dt, ride, car, next.heading);
    fox.pace = 0;
    fox.swimming = false;
    fox.grounded = true;
    fox.velocity.set(0, 0, 0);
    if (car.bike) this.rattle(dt, ride.speed, gas);
    else this.roar(ride, car, next.heading, gas, turn);
  }

  /** Pose le véhicule et son conducteur à leur place. */
  place({ root, wheels, steer, spin, pitch, roll, speed, kind }: Ride): void {
    const { fox } = this.crew;
    const { seat, bike } = CARS[kind];
    root.position.copy(fox.position);
    // La caisse penche dans les virages et se cabre à l'accélération ; un vélo, lui, se couche vers l'intérieur.
    root.rotation.set(pitch, fox.heading, roll + (bike ? MathUtils.clamp(-steer * speed * 0.16, -0.42, 0.42) : MathUtils.clamp(steer * speed * 0.006, -0.05, 0.05)));
    for (const { hub, tire, front } of wheels) {
      if (front) hub.rotation.y = -steer;
      tire.rotation.x = spin;
    }
    fox.actor.root.position.set(0, seat.y, seat.z);
    fox.actor.root.rotation.y = 0;
  }

  private assemble(kind: number): Ride {
    const { fox, scenery: { kit, scene } } = this.crew;
    const { body, wheel, voxel, axle, seat, bike, top } = CARS[kind];
    const root = new Group();
    root.rotation.order = 'YXZ';
    root.add(kit.object(body, { voxel, sheltered: true }, `body:${kind}`));
    const wheels = [axle.front, axle.rear].flatMap((ahead) => (bike ? [0] : [-1, 1]).map((side) => {
      const [hub, tire] = [new Group(), kit.object(wheel, { voxel, sheltered: true }, `wheel:${kind}`)];
      hub.position.set(side * axle.x, axle.radius, ahead);
      hub.add(tire);
      root.add(hub);
      return { hub, tire, front: ahead > 0 };
    }));
    scene.add(root);
    fox.actor.root.position.set(0, seat.y, seat.z);
    root.add(fox.actor.root);
    return { kind, root, wheels, top, turbo: bike ? null : FULL, speed: 0, steer: 0, spin: 0, pitch: 0, roll: 0 };
  }

  /** À gauche si la place est libre, sinon à droite, sinon derrière. */
  private roomBeside({ width, length }: Car, { x, z }: Point, heading: number): Point {
    const { town } = this.crew.scenery;
    const [aside, behind] = [width / 2 + 0.95, length / 2 + 1.1];
    const places = [[aside, 0], [-aside, 0], [0, -behind], [0, behind]].map(([right, ahead]) => ({ x: x + right * Math.cos(heading) + ahead * Math.sin(heading), z: z - right * Math.sin(heading) + ahead * Math.cos(heading) }));
    return places.find((p) => town.colliders.free(p.x, town.ground(p.x, p.z), p.z, 0.45) && town.ground(p.x, p.z) > WATER_LEVEL) ?? places[0];
  }

  private pick(what: Summoned): number {
    switch (what) {
      case 'camaro': return CAMARO;
      case 'bike': return any(BIKES);
      case 'rare': return RARES[1 + (this.shownRare++ % (RARES.length - 1))];
      case 'car': return Math.floor(Math.random() * CAMARO);
    }
  }

  /** Vitesse de pointe du moment : la pente pour un vélo, le turbo pour une voiture. */
  private tune(dt: number, ride: Ride, car: Car, gas: number): void {
    const { fox, scenery: { input, audio } } = this.crew;
    if (car.bike) ride.top += (bikeTop(this.grade(fox.position, fox.heading)) - ride.top) * Math.min(1, dt * 1.6);
    if (!ride.turbo) return;
    const before = ride.turbo.on;
    ride.turbo = turbo(ride.turbo, gas > 0 && input.boosting, dt);
    if (ride.turbo.on && !before) audio.play('turbo');
    // La pointe monte vite, et retombe en douceur une fois la réserve vide.
    const goal = car.top * (ride.turbo.on ? SURGE.top : 1);
    ride.top += (goal - ride.top) * Math.min(1, dt * (goal > ride.top ? 4 : 0.9));
  }

  /** Pente du sol dans cette direction : positive si l'on monte. */
  private grade({ x, z }: Point, heading: number): number {
    const { terrain } = this.crew.scenery;
    const [ux, uz] = [Math.sin(heading) * 2, Math.cos(heading) * 2];
    return (terrain.relief(x + ux, z + uz) - terrain.relief(x - ux, z - uz)) / 4;
  }

  /** Avance d'un pas, et rend la vitesse qui reste après les buissons, les murs et la rive. */
  private advance(dt: number, car: Car, { heading, speed }: Motion): number {
    const { fox, scenery: { town, audio, counter } } = this.crew;
    const p = fox.position;
    // Sur la glace, la voiture tourne mais continue un moment tout droit.
    const grip = this.crew.scenery.town.icy(p.x, p.y, p.z) ? 1 - Math.exp(-dt * 1.4) : 1;
    this.course = grip === 1 ? heading : this.course + turnBetween(this.course, heading) * grip;
    const [ux, uz] = [Math.sin(this.course), Math.cos(this.course)];
    const wanted = speed * dt;
    const to = { x: p.x + ux * wanted, z: p.z + uz * wanted };
    const body = carBody(car);
    const crushed = this.crew.scenery.noclip ? 0 : body.reduce((sum, { ahead, radius }) => sum + town.trample(to.x + ux * ahead, p.y, to.z + uz * ahead, radius + 0.1), 0);
    if (crushed > 0) {
      audio.play('rustle');
      counter.add('bushes', crushed);
    }
    const pushed = this.crew.scenery.noclip ? to : town.colliders.advance(p, p.y, to, heading, body);
    // Un buisson freine à peine.
    const left = speed * 0.95 ** crushed;
    if (this.blocked(pushed, this.course, Math.sign(speed || 1) * car.length * 0.5)) return left * -0.25;
    const done = (pushed.x - p.x) * ux + (pushed.z - p.z) * uz;
    counter.add(car.bike ? 'cycled' : 'driven', Math.hypot(pushed.x - p.x, pushed.z - p.z));
    p.x = pushed.x;
    p.z = pushed.z;
    fox.heading = heading;
    if (Math.abs(wanted) <= 1e-4) return left;
    // Un mur de face arrête net ; un frottement ralentit seulement.
    const kept = MathUtils.clamp(done / wanted, 0, 1);
    if (kept < 0.55 && Math.abs(left) > 4) audio.play('thud');
    return kept < 0.97 ? left * kept * 0.96 : left;
  }

  /** Ni dans l'eau, ni contre une falaise. `ahead` : distance jusqu'au pare-chocs. */
  private blocked(at: Point, heading: number, ahead: number): boolean {
    if (this.crew.scenery.noclip) return false;
    const { fox: { position: p }, scenery: { town } } = this.crew;
    const [ground, edge] = [town.ground(at.x, at.z), town.ground(at.x + Math.sin(heading) * ahead, at.z + Math.cos(heading) * ahead)];
    return Math.min(ground, edge) < WATER_LEVEL + 0.2 || Math.max(ground, edge) - Math.max(p.y, town.ground(p.x, p.z)) > 1.1;
  }

  /** Les roues suivent le sol, en long et en large. */
  private followRoad(dt: number, ride: Ride, { axle }: Car, heading: number): void {
    const { fox: { position: p }, scenery: { town } } = this.crew;
    const [ux, uz] = [Math.sin(heading), Math.cos(heading)];
    p.y += (Math.max(town.ground(p.x, p.z), town.colliders.floor(p.x, p.y, p.z, 0.6)) - p.y) * Math.min(1, dt * (11 + Math.abs(ride.speed)));
    const [front, back] = [1, -1].map((s) => town.ground(p.x + ux * s * axle.front, p.z + uz * s * axle.front));
    ride.pitch += (Math.atan2(back - front, axle.front * 2) - ride.pitch) * Math.min(1, dt * 7);
    const [left, right] = [1, -1].map((s) => town.ground(p.x + uz * s * axle.x, p.z - ux * s * axle.x));
    ride.roll += (Math.atan2(left - right, axle.x * 2) - ride.roll) * Math.min(1, dt * 7);
  }

  private rattle(dt: number, speed: number, gas: number): void {
    this.chain += Math.abs(speed) * dt;
    if (this.chain <= 1.1 || gas <= 0) return;
    this.chain = 0;
    this.crew.scenery.audio.play('chain');
  }

  /** Le moteur, la fumée d'un démarrage en trombe ou d'un virage serré, et les flammes du turbo. */
  private roar({ speed, turbo: boost }: Ride, car: Car, heading: number, gas: number, turn: number): void {
    const { fox: { position: p }, scenery: { audio, effects } } = this.crew;
    const [ux, uz] = [Math.sin(heading), Math.cos(heading)];
    if (car.muscle && ((gas > 0 && speed > 0.5 && speed < 9) || (Math.abs(turn) > 0.5 && speed > 15))) effects.puff(p.x - ux * 1.9, p.y, p.z - uz * 1.9, 0xe9e6df, 2);
    const back = car.length * 0.52;
    if (boost?.on) for (const s of EXHAUSTS) effects.puff(p.x - ux * back + uz * s, p.y + 0.15, p.z - uz * back - ux * s, any([0xffb347, 0x7fd0ff]), 1);
    audio.engine(Math.min(1, Math.abs(speed) / car.top), car.muscle);
  }
}

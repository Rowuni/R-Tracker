import { DASH, FLOAT, fly } from '../core/flight';
import { SKATE, glide, type Drift } from '../core/glide';
import type { Point } from '../core/nav';
import { turnBetween } from '../core/shot';
import { WATER_LEVEL } from '../world/layout';
import type { Spot } from '../world/zone';
import { AFLOAT, type Fox } from './fox';
import type { Scenery } from './scenery';
import type { Limit } from './types';

export const WALK = 5.4;
const RUN = 10;
/** Avec les bottes de course. */
const BOOTS = 1.3;
const SWIM = 3.8;
const JUMP = 8.6;
const GRAVITY = 23;
/** Jusqu'où l'on s'éloigne du rivage à la nage, puis dans les airs, en mètres. */
const [OFFSHORE, ALOFT] = [20, 75];
/** Temps entre deux appuis sur la touche de saut pour s'envoler, en secondes. */
const DOUBLE_TAP = 0.45;
/** Entre deux personnages qui se parlent. */
const TALK_DISTANCE = 2;
const [DUST, POWDER] = [0xe8dcc4, 0xffffff];
/** À partir de cette vitesse, les tas de feuilles s'envolent. */
const BRISK = 3.5;

/** Où l'on veut aller : une direction, de longueur 1 au plus, et si l'on court. */
interface Wish {
  dx: number;
  dz: number;
  fast: boolean;
}

interface Step {
  /** Angle de la vue : la touche « avant » va toujours vers le haut de l'écran. */
  view: number;
  /** La personne à qui l'on parle ; null si l'on se promène. */
  speaker: Spot | null;
  /** Aucune fenêtre ouverte : ces pas comptent pour le tutoriel. */
  free: boolean;
}

/** À pied, à la nage et sous l'hélice. */
export class Walking {
  /** Outil de la console : courir plus vite. */
  haste = 1;
  boots = false;
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private tappedAt = -Infinity;
  private warnedAt = -Infinity;
  private stepIn = 0;
  /** Élan sur la glace ; null sur la terre ferme. */
  private drift: Drift | null = null;

  constructor(fox: Fox, scenery: Scenery) {
    this.fox = fox;
    this.scenery = scenery;
  }

  move(dt: number, { view, speaker, free }: Step): void {
    const { fox } = this;
    const { dx, dz, fast } = this.wish(view);
    const amount = Math.hypot(dx, dz);
    fox.pace += (amount * this.top(fast) - fox.pace) * Math.min(1, dt * 11);
    if (amount > 0.05) fox.heading += turnBetween(fox.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 12);
    if (speaker) this.face(dt, speaker);
    if (this.slippery) this.skate(dt, dx, dz, fast);
    else if (fox.pace > 0.05 || speaker) {
      const [ux, uz] = amount > 0.05 ? [dx / amount, dz / amount] : [Math.sin(fox.heading), Math.cos(fox.heading)];
      const back = speaker ? this.stepBack(dt, speaker) : { x: 0, z: 0 };
      const advanced = this.advance(ux * fox.pace * dt + back.x, uz * fox.pace * dt + back.z);
      if (!this.scenery.noclip) this.scenery.counter.add(fox.flying ? 'flown' : fox.swimming ? 'swum' : 'walked', advanced);
      if (free) fox.deeds.walked += advanced;
      if (free && fast) fox.deeds.ran += advanced;
      if (fox.walkTo && advanced < fox.pace * dt * 0.35) fox.walkTo.stuck += dt;
    }
    if (!this.scenery.room && fox.grounded && fox.pace > BRISK && this.scenery.town.stir(fox.position.x, fox.position.z)) this.scenery.audio.play('rustle');
    this.fall(dt);
    this.footsteps(dt);
  }

  /** Vrai sur un lac gelé ; en y arrivant ou en le quittant, le renard garde son élan. */
  private get slippery(): boolean {
    const { fox, scenery } = this;
    const { x, y, z } = fox.position;
    const icy = fox.grounded && !scenery.room && !scenery.noclip && scenery.town.icy(x, y, z);
    if (icy) this.drift ??= { x: Math.sin(fox.heading) * fox.pace, z: Math.cos(fox.heading) * fox.pace };
    else this.drift = null;
    return icy;
  }

  private skate(dt: number, dx: number, dz: number, fast: boolean): void {
    const { fox, scenery } = this;
    const top = this.top(fast) * SKATE;
    const drift = glide(this.drift!, { x: dx * top, z: dz * top }, dt);
    const speed = Math.hypot(drift.x, drift.z);
    const advanced = this.advance(drift.x * dt, drift.z * dt);
    // Contre la rive ou une barque, l'élan se perd d'un coup.
    this.drift = speed > 0.5 && advanced < speed * dt * 0.4 ? { x: drift.x * 0.3, z: drift.z * 0.3 } : drift;
    scenery.counter.add('walked', advanced);
    fox.deeds.walked += advanced;
    // Les pattes ne bougent que s'il pousse ; sinon, il se laisse glisser.
    fox.pace = Math.hypot(dx, dz) * speed;
    if (fox.walkTo && advanced < speed * dt * 0.35) fox.walkTo.stuck += dt;
  }

  jump(): void {
    const { fox, scenery } = this;
    if (this.scenery.noclip || fox.ride) return;
    const twice = scenery.time - this.tappedAt < DOUBLE_TAP;
    this.tappedAt = twice ? -Infinity : scenery.time;
    // Deux appuis rapprochés, et l'hélice démarre : un simple saut ne fait jamais décoller.
    if (twice && fox.blades && !fox.flying && !scenery.room && !fox.swimming && !fox.grounded) {
      fox.velocity.y = Math.max(fox.velocity.y, 3);
      fox.setFlying(true);
      return;
    }
    if (!fox.grounded && !fox.swimming) return;
    fox.deeds.jumped++;
    scenery.counter.add('jumps');
    fox.velocity.y = fox.swimming ? JUMP * 0.9 : JUMP;
    fox.grounded = false;
    scenery.audio.play('jump');
  }

  /** Les touches d'abord ; sinon, l'endroit où l'on a cliqué. */
  private wish(view: number): Wish {
    const { fox } = this;
    const { x: right, y: forward, run } = this.scenery.input.read();
    if (right !== 0 || forward !== 0) {
      fox.walkTo = null;
      return { dx: right * Math.cos(view) - forward * Math.sin(view), dz: -right * Math.sin(view) - forward * Math.cos(view), fast: run };
    }
    if (fox.walkTo) {
      const [ox, oz] = [fox.walkTo.x - fox.position.x, fox.walkTo.z - fox.position.z];
      const left = Math.hypot(ox, oz);
      if (left >= 0.35 && fox.walkTo.stuck <= 0.5) return { dx: ox / left, dz: oz / left, fast: left > 12 };
      fox.walkTo = null;
    }
    return { dx: 0, dz: 0, fast: run };
  }

  private top(fast: boolean): number {
    const { fox } = this;
    const own = fox.flying ? (fast ? DASH : FLOAT) : fox.swimming ? SWIM : fast ? RUN * (this.boots ? BOOTS : 1) : WALK;
    return own * this.haste * (this.scenery.noclip && fast ? 2 : 1);
  }

  /** Avance en glissant le long des murs ; rend la distance vraiment parcourue. */
  private advance(x: number, z: number): number {
    const { fox: { position: p, heading }, scenery } = this;
    const before = { x: p.x, z: p.z };
    const to = { x: p.x + x, z: p.z + z };
    const pushed = this.scenery.noclip ? to : scenery.zone.colliders.advance(before, p.y, to, heading);
    p.x = pushed.x;
    p.z = pushed.z;
    if (!scenery.room && !this.scenery.noclip) this.keepAshore(before);
    return Math.hypot(p.x - before.x, p.z - before.z);
  }

  private face(dt: number, spot: Spot): void {
    const { fox } = this;
    const { x, z } = spot.face ?? spot;
    fox.heading += turnBetween(fox.heading, Math.atan2(x - fox.position.x, z - fox.position.z)) * Math.min(1, dt * 7);
  }

  /** Trop près pour parler : on recule d'un pas. */
  private stepBack(dt: number, spot: Spot): Point {
    const { x, z } = spot.face ?? spot;
    const [dx, dz] = [this.fox.position.x - x, this.fox.position.z - z];
    const distance = Math.hypot(dx, dz);
    if (distance >= TALK_DISTANCE || distance < 1e-3) return { x: 0, z: 0 };
    const step = ((TALK_DISTANCE - distance) / distance) * Math.min(1, dt * 8);
    return { x: dx * step, z: dz * step };
  }

  private keepAshore(before: Point): void {
    const { fox: { position: { x, z }, flying }, scenery: { terrain, layout: { town, far, bridge }, open } } = this;
    // Pont fermé : ni à la nage, ni en volant.
    if (!open && x < bridge.x && before.x >= bridge.x) {
      this.turnBack(before, 'bridge');
      return;
    }
    const out = terrain.shore(x, z);
    // Jetée et port avancent dans la mer, et un bras de mer sépare les deux îles : on peut y nager.
    const strait = x < town.west && x > far.town.east && Math.abs(z - bridge.z) < 70;
    const limit = flying ? ALOFT : strait || (x > -45 && x < 112 && z > 60) ? 54 : OFFSHORE;
    if (out < limit || out < terrain.shore(before.x, before.z)) return;
    this.turnBack(before, flying ? 'wind' : 'water');
  }

  private turnBack(before: Point, why: Limit): void {
    const { fox, scenery } = this;
    fox.position.x = before.x;
    fox.position.z = before.z;
    fox.walkTo = null;
    if (scenery.time - this.warnedAt <= 6) return;
    this.warnedAt = scenery.time;
    scenery.events.onFar(why);
  }

  /** La touche de saut monte, celle du flair descend. */
  private get climb(): number {
    const { input } = this.scenery;
    return (input.holds('jump') ? 1 : 0) - (input.holds('sniff') ? 1 : 0);
  }

  private fall(dt: number): void {
    const { fox } = this;
    if (this.scenery.noclip) this.hover(dt);
    else if (fox.flying) this.glide(dt);
    else {
      const floor = fox.floor();
      const wet = !this.scenery.room && floor < AFLOAT;
      if (wet && fox.position.y <= AFLOAT + 0.02 && fox.velocity.y <= 0) this.float(dt);
      else {
        if (fox.swimming && !wet) fox.grounded = true;
        fox.swimming = false;
        this.land(dt, floor);
      }
    }
  }

  /** Sans collisions : ni sol, ni chute. */
  private hover(dt: number): void {
    const { fox } = this;
    fox.position.y = Math.max(-3, fox.position.y + this.climb * 9 * this.haste * dt);
    fox.velocity.set(0, 0, 0);
    fox.swimming = false;
    fox.grounded = true;
  }

  private glide(dt: number): void {
    const { fox, climb, scenery: { audio, effects } } = this;
    const { position: p } = fox;
    const { y, speed, landed } = fly({ y: p.y, speed: fox.velocity.y }, climb, fox.floor(), AFLOAT, dt);
    p.y = y;
    fox.velocity.y = speed;
    fox.grounded = fox.swimming = false;
    audio.propeller(Math.min(1, (climb > 0 ? 0.7 : 0.2) + fox.pace / (DASH * 2)));
    if (!landed) return;
    fox.setFlying(false);
    if (y > AFLOAT) {
      fox.grounded = true;
      audio.play('step');
      effects.puff(p.x, p.y, p.z, this.dust, 8);
    }
  }

  private float(dt: number): void {
    const { fox, scenery: { audio, effects } } = this;
    const { position: p } = fox;
    if (!fox.swimming) {
      effects.splash(p.x, WATER_LEVEL, p.z);
      audio.play('splash');
    }
    fox.swimming = true;
    fox.grounded = false;
    fox.velocity.y = 0;
    p.y += (AFLOAT - p.y) * Math.min(1, dt * 8);
  }

  private land(dt: number, floor: number): void {
    const { fox, scenery: { effects } } = this;
    const { position: p, velocity } = fox;
    if (fox.grounded && p.y - floor < 0.55 && velocity.y <= 0) {
      // Suit le relief sans rebondir sur chaque marche.
      p.y += (floor - p.y) * Math.min(1, dt * 16);
      if (Math.abs(floor - p.y) < 0.01) p.y = floor;
      return;
    }
    velocity.y -= GRAVITY * dt;
    p.y += velocity.y * dt;
    if (p.y > floor || velocity.y > 0) {
      fox.grounded = false;
      return;
    }
    p.y = floor;
    velocity.y = 0;
    if (!fox.grounded) effects.puff(p.x, p.y, p.z, this.dust, 5);
    fox.grounded = true;
  }

  private get dust(): number {
    return this.scenery.season === 'winter' ? POWDER : DUST;
  }

  private footsteps(dt: number): void {
    const { fox, scenery: { room, audio, effects } } = this;
    if (!fox.grounded || fox.pace < 1 || this.drift) return;
    this.stepIn -= dt * fox.pace;
    if (this.stepIn > 0) return;
    this.stepIn = 1.7;
    audio.play('step');
    if (fox.pace > WALK + 1 && !room) effects.puff(fox.position.x, fox.position.y, fox.position.z, this.dust);
  }
}

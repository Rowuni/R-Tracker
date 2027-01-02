import { pace, type Point } from '../core/nav';
import { Trail } from '../core/trail';
import type { Target } from '../quests';
import type { Scent } from '../save';
import { MARKET_STOP } from '../world/hub/plaza';
import { PORT_STOP, WATER_LEVEL } from '../world/layout';
import type { Find } from '../world/town/finds';
import type { Fox } from './fox';
import type { Scenery } from './scenery';

/** Temps accordé à une recherche de chemin, par image, en millisecondes. */
const THINK = 3;
/** Quand il reste moins de chemin que cela, l'étape suivante se cherche. */
const PROLONG = 45;
/** Mètres entre deux bouffées d'odeur. */
const SCENT_STEP = 1.3;
const [GOLD, AMBER] = [0xffc531, 0xff9a3d];
/** Couleur de la piste, selon ce qu'elle trouve. */
const TRAILS: Readonly<Record<Find['icon'], number>> = { triage: GOLD, grapes: 0xb28dff, duckling: 0x7fd4ff };

interface Whiff {
  x: number;
  y: number;
  z: number;
  at: number;
  color: number;
}

/** Montre le chemin : la traînée jaune vers une destination, et la piste du flair. */
export class Guide {
  target: Target | null = null;
  /** Ce que cherche le flair. */
  scentFor: Scent = 'all';
  readonly line = new Trail();
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private stale = true;
  private arrived = false;
  private laidAt = -Infinity;
  /** Étape du trajet en cours de recherche. */
  private seek: { from: Point; to: Point; extend: boolean } | null = null;
  private legEnd: Point | null = null;
  private nose: { from: Point; goal: Point; color: number } | null = null;
  private readonly scent: Whiff[] = [];

  constructor(fox: Fox, scenery: Scenery) {
    this.fox = fox;
    this.scenery = scenery;
    scenery.scene.add(this.line.object);
  }

  get goal(): Point | null {
    return this.target && this.locate(this.target);
  }

  locate(target: Target): Point | null {
    if (!('spot' in target)) return this.scenery.doorOf(target);
    const { layout: { far, bridge } } = this.scenery;
    // Le bus de l'île d'en face s'arrête au bout du pont.
    return { port: PORT_STOP, market: MARKET_STOP, far: { x: far.gate.x - 4, z: bridge.z + 5 } }[target.spot];
  }

  aim(target: Target | null): void {
    if (JSON.stringify(target) === JSON.stringify(this.target)) return;
    this.target = target;
    this.arrived = false;
    this.line.clear();
    this.reroute();
  }

  /** Le terrain ou le renard ont changé : la traînée se redessine, l'ancienne reste en attendant. */
  refresh(): void {
    this.stale = true;
  }

  /** Le trajet n'est plus le même : à pied puis en voiture, ou d'une pièce à la rue. */
  reroute(): void {
    this.stale = true;
    this.seek = null;
    this.legEnd = null;
  }

  /** On change de lieu. */
  leavePlace(): void {
    this.line.clear();
    this.reroute();
  }

  forgetScent(): void {
    this.nose = null;
  }

  update(): void {
    this.lead();
    this.track();
    while (this.scent.length > 0 && this.scent[0].at <= this.scenery.time) {
      const { x, y, z, color } = this.scent.shift()!;
      this.scenery.effects.scent(x, y, z, color);
    }
  }

  /** Piste du renard : vers ce qu'on lui demande de flairer, sinon vers le but choisi, sinon vers la trouvaille la plus proche. */
  sniff(): void {
    const { fox, scenery: { audio, room, zone, time } } = this;
    // En vol, cette touche fait descendre.
    if (fox.flying || this.scent.length > 0 || this.nose) return;
    audio.play('sniff');
    fox.deeds.sniffed++;
    if (room) {
      zone.spots.forEach((spot, i) => { if (spot.marker !== undefined) this.scent.push({ x: spot.x, y: 0.5, z: spot.z, at: time + i * 0.06, color: GOLD }); });
      return;
    }
    const { town } = this.scenery;
    const { x, z } = fox.position;
    const aim = this.scentFor === 'all' ? this.goal : null;
    const find = aim ? null : town.nearestFind(x, z, this.scentFor);
    const goal = aim ?? find;
    if (goal) this.nose = { from: { x, z }, goal: town.leg({ x, z }, { x: goal.x, z: goal.z }, 'nose'), color: find ? TRAILS[find.icon] : AMBER };
    else this.scenery.events.onLost(this.scentFor);
  }

  /** Le flair cherche son chemin sur plusieurs images, puis la piste s'allume. */
  private track(): void {
    const { nose, scenery: { room, time } } = this;
    if (!nose || room) return;
    const { town } = this.scenery;
    const path = town.route(nose.from, nose.goal, THINK, 'nose');
    if (path === undefined) return;
    this.nose = null;
    if (!path) return;
    const { y } = this.fox.position;
    pace(path, SCENT_STEP, 20).forEach((p, i) => {
      this.scent.push({ x: p.x, y: Math.max(town.ground(p.x, p.z), WATER_LEVEL, y - 1) + 0.55, z: p.z, at: time + 0.35 + i * 0.05, color: nose.color });
    });
  }

  /** But de la traînée dans le lieu où l'on est : la porte, ou la sortie si c'est ailleurs. */
  private nextStop(): Point | null {
    const { target, goal, fox, scenery: { room, place } } = this;
    if (!target) return null;
    if (!room) return goal && fox.ride ? this.scenery.town.kerb(goal) : goal;
    const here = !('spot' in target) && JSON.stringify(target) === JSON.stringify(place);
    return here ? null : room.entrance;
  }

  private reached({ x, z }: Point): boolean {
    const { fox, scenery: { room } } = this;
    const close = room ? 1.6 : fox.ride ? 7 : 3.4;
    return Math.hypot(x - fox.position.x, z - fox.position.z) < close;
  }

  private lead(): void {
    const { line, fox, scenery: { room, time, events } } = this;
    const goal = this.nextStop();
    const near = goal !== null && this.reached(goal);
    if (goal && near && !room && !this.arrived) {
      this.arrived = true;
      events.onArrive();
    }
    if (!goal || near) {
      line.clear();
      this.stale = true;
      return;
    }
    if (!this.stale && !line.follow(fox.position, fox.ride ? 9 : 4)) {
      this.stale = true;
      this.seek = null;
    }
    // Un long trajet se cherche par étapes : la suivante s'ajoute avant que le renard n'arrive au bout.
    const more = !this.stale && this.legEnd !== null && line.end !== null && line.length < PROLONG;
    if ((this.stale || more) && (fox.grounded || fox.flying || line.empty) && time - this.laidAt > 0.4) this.lay(goal, more);
    line.update(time, fox.position);
  }

  /** La recherche s'étale sur plusieurs images ; l'ancienne traînée reste en attendant. */
  private lay(goal: Point, extend: boolean): void {
    const { line, fox: { position, ride }, scenery: { zone, room, time } } = this;
    const use = ride ? 'drive' : 'line';
    if (!this.seek) {
      const from = extend ? line.end! : { x: position.x, z: position.z };
      this.seek = { from, to: zone.leg(from, goal, use), extend };
    }
    const { from, to } = this.seek;
    let path = zone.route(from, to, THINK, use);
    if (path === undefined) return;
    // Le renard a bougé entre-temps : le reste du trajet est déjà connu.
    if (!extend) path = zone.route(position, to, THINK, use) ?? path;
    this.seek = null;
    this.stale = false;
    this.laidAt = time;
    this.legEnd = Math.hypot(to.x - goal.x, to.z - goal.z) < 1 ? null : to;
    if (path) line.lay(path, (x, z) => (room ? 0 : Math.max(this.scenery.town.ground(x, z), WATER_LEVEL)), extend);
    else if (!extend) line.clear();
  }
}

import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { ISO_FOV, ISO_PITCH, aside, blend, distanceOf, ease, heightAt, nearestCorner, positionOf, turnBetween, type Shot } from '../core/shot';
import { CARS } from '../models/cars';
import type { ViewMode } from '../save';
import { headingAt, type BusStop } from '../world/buses';
import { roomFor } from '../world/hub/home';
import { WATER_LEVEL, doorstep } from '../world/layout';
import type { Room } from '../world/room';
import type { Spot } from '../world/zone';
import type { Fox } from './fox';
import type { Scenery } from './scenery';

export const FOV = 48;
/** Plus large en hauteur, sur un écran étroit. */
const TALL_FOV = 60;
const ROOM_PITCH = 0.715;
/** Durée d'un mouvement de caméra, en secondes. */
const GLIDE = 0.85;

/** Ce que la main demande : tourner, lever, approcher. */
interface Hand {
  yaw: number;
  pitch: number;
  zoom: number;
}

/** La caméra : elle suit le renard, se faufile dans les pièces, et glisse vers ce qu'on lui montre. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 900);
  readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Ce que la caméra regarde, un peu en retard sur le renard. */
  readonly focus = new Vector3();
  mode: ViewMode;
  /** Vitesse à laquelle la main tourne la caméra. */
  turning = 1;
  yaw = 0;
  pitch = 0.27;
  distance = 9.5;
  shot: Shot;
  /** Avancée du mouvement en cours, de 0 à 1. */
  glide = 1;
  /** Cadrage demandé ; null : celui du jeu. */
  framed: Shot | null = null;
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private readonly screen: () => { width: number; height: number };
  private origin: Shot;
  /** Le temps d'un trajet en bus. */
  private cinema: Shot | null = null;
  /** Recul, raccourci par les murs du garage. */
  private leash = 9.5;
  /** Recul en vol, de 0 à 1. */
  private soar = 0;
  /** Dans une pièce : autour de quoi tourne la caméra, et de combien. */
  private roomYaw = 0;
  private roomPitch = ROOM_PITCH;
  private roomZoom = 1;
  /** Vue isométrique : coin visé, angle affiché et hauteur de décor visible. */
  private corner = Math.PI / 4;
  private isoYaw = Math.PI / 4;
  private isoHeight = 21;
  /** Regard levé vers le ciel, de 0 à 1, et jusqu'à quand. */
  private gaze = 0;
  private gazeUntil = 0;

  constructor(fox: Fox, scenery: Scenery, mode: ViewMode, screen: () => { width: number; height: number }) {
    this.fox = fox;
    this.scenery = scenery;
    this.mode = mode;
    this.screen = screen;
    this.shot = this.origin = this.standard(0, { yaw: 0, pitch: 0, zoom: 0 });
  }

  /** Mètres de recul qui n'épaississent pas le brouillard : la vue isométrique se prend de très loin. */
  get back(): number {
    return Math.max(0, distanceOf(this.shot) - 12);
  }

  get aspect(): number {
    const { width, height } = this.screen();
    return width / height;
  }

  /** Angle de la vue, d'où qu'on regarde. */
  get facing(): number {
    return this.mode === 'iso' || this.scenery.room ? this.shot.yaw : this.yaw;
  }

  /** Repart d'ici, en douceur, vers le prochain cadrage. */
  cut(): void {
    this.origin = this.shot;
    this.glide = this.calm.matches ? 1 : 0;
  }

  /** Se place d'un coup sur le renard. */
  snap(): void {
    this.focus.copy(this.fox.position);
  }

  reset(): void {
    this.snap();
    this.shot = this.origin = this.base(0);
  }

  settle(): void {
    this.fox.settle();
    this.snap();
  }

  /** Se range derrière le renard. */
  behind(): void {
    this.yaw = this.fox.heading + Math.PI;
  }

  enterRoom(): void {
    this.roomYaw = 0;
    this.roomPitch = ROOM_PITCH;
    this.roomZoom = 1;
  }

  setMode(mode: ViewMode): void {
    this.cut();
    this.mode = mode;
    if (mode === 'iso') this.corner = this.isoYaw = nearestCorner(this.yaw);
    else this.behind();
  }

  turn(): void {
    if (this.mode === 'iso') this.corner = nearestCorner(this.corner + Math.PI / 2);
    else if (this.scenery.room) this.roomYaw = Math.round((this.roomYaw + Math.PI / 2) / (Math.PI / 2)) * (Math.PI / 2);
    else this.behind();
  }

  /** Lève les yeux pendant tant de secondes. */
  lookUp(seconds: number): void {
    this.gazeUntil = this.scenery.time + seconds;
  }

  /** Loin devant la caméra, qui lève les yeux ; en vue isométrique, juste à côté. */
  skyward(): { x: number; z: number } {
    const { x, z } = this.fox.position;
    const [yaw, away] = this.mode === 'iso' ? [this.isoYaw, 3] : [this.yaw, 20];
    return { x: x - Math.sin(yaw) * away, z: z - Math.cos(yaw) * away };
  }

  /** Cadre l'arrêt depuis le trottoir, un peu en avant : on voit venir le bus, et qui y monte. null : revient au jeu. */
  film(stop: BusStop | null): void {
    this.origin = this.shot;
    this.glide = 0;
    if (!stop) {
      this.cinema = null;
      return;
    }
    const [middle, heading] = [doorstep(stop.x, stop.z, stop.yaw, stop.lane * 0.55), headingAt(stop)];
    const y = this.scenery.town.ground(stop.x, stop.z) + 1.3;
    if (this.mode === 'iso') this.cinema = { ...middle, y, yaw: this.isoYaw, pitch: ISO_PITCH, height: 17, fov: ISO_FOV };
    else this.cinema = { ...middle, y, yaw: Math.atan2(Math.sin(heading) - Math.sin(stop.yaw) * 0.42, Math.cos(heading) - Math.cos(stop.yaw) * 0.42), pitch: 0.17, height: this.aspect < 1 ? 11 : 7.6, fov: FOV };
  }

  endFilm(): void {
    this.cinema = null;
  }

  /** Plan rapproché de deux personnages, la bulle de dialogue en dessous. */
  talk(spot: Spot): Shot {
    const { fox: { position: p }, scenery: { room }, aspect } = this;
    const face = spot.face ?? { x: spot.x, y: (spot.y ?? 0) + 1, z: spot.z };
    const middle = { x: (face.x + p.x) / 2, z: (face.z + p.z) / 2 };
    const height = Math.max(3.1, Math.hypot(face.x - p.x, face.z - p.z) * 1.15) * (aspect < 1 ? 1.35 : 1);
    const subject = { ...middle, y: Math.max(face.y, p.y + 0.9) - height * 0.17 };
    if (this.mode === 'iso') return { ...subject, yaw: this.isoYaw, pitch: ISO_PITCH, height: height * 1.8, fov: ISO_FOV };
    if (spot.view !== undefined) return { ...subject, yaw: spot.view, pitch: 0.2, height, fov: FOV };
    // De profil : le renard ne cache pas son interlocuteur. Murs et bâtiments gênants s'effacent.
    const side = Math.atan2(face.x - p.x, face.z - p.z) + Math.PI / 2;
    const profile = Math.abs(turnBetween(room ? this.roomYaw : this.yaw, side)) < Math.PI / 2 ? side : side + Math.PI;
    // Fenêtre étroite : presque dans l'axe, pour que les deux tiennent dans la largeur.
    const angle = aspect < 1 ? 0.95 : room ? 0.45 : 0;
    const yaw = profile + Math.sign(turnBetween(profile, side + Math.PI / 2)) * angle;
    return { ...subject, yaw, pitch: room ? 0.24 : 0.14, height: height * (room ? 1.1 : 1), fov: FOV };
  }

  /** Le renard en pied, pour essayer un chapeau. */
  portrait(): Shot {
    const { fox, scenery: { room } } = this;
    if (room) fox.heading = 0.25;
    const { x, y, z } = fox.position;
    return aside({ x, y: y + 0.95, z, yaw: fox.heading + (room ? -0.1 : 0.35), pitch: 0.12, height: 2.7, fov: FOV }, this.aspect);
  }

  update(dt: number): void {
    const { fox, camera, scenery: { room } } = this;
    // Au volant, la caméra reste accrochée : à trente mètres par seconde, elle prendrait trop de retard.
    this.focus.lerp(fox.position, Math.min(1, dt * (fox.ride ? 9 + Math.abs(fox.speed) * 1.2 : 9)));
    const base = this.cinema ?? this.base(dt);
    this.glide = Math.min(1, this.glide + dt / GLIDE);
    this.shot = blend(this.origin, this.framed ?? base, ease(this.glide));

    const { shot } = this;
    const away = distanceOf(shot);
    camera.fov = shot.fov;
    camera.near = Math.max(0.1, away * 0.04);
    camera.far = away + 900;
    camera.position.set(...positionOf(shot));
    if (!room && !this.framed) camera.position.y = Math.max(camera.position.y, Math.max(this.scenery.terrain.height(camera.position.x, camera.position.z), WATER_LEVEL) + 0.4);
    camera.lookAt(shot.x, shot.y, shot.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Cadrage du jeu ; pendant un feu d'artifice, la caméra lève les yeux. */
  private base(dt: number): Shot {
    const { scenery } = this;
    this.gaze += ((!scenery.room && scenery.time < this.gazeUntil ? 1 : 0) - this.gaze) * Math.min(1, dt * 2.6);
    const shot = this.standard(dt, this.hand());
    if (this.gaze < 0.004) return shot;
    const iso = this.mode === 'iso';
    return { ...shot, y: shot.y + this.gaze * (iso ? 7 : 5.5), pitch: iso ? shot.pitch : MathUtils.lerp(shot.pitch, 0.02, this.gaze), height: shot.height * (1 + this.gaze * 0.6) };
  }

  /** Ce que la souris ou le stick a demandé depuis la dernière image. */
  private hand(): Hand {
    const { turning, scenery: { input } } = this;
    const [yaw, pitch, zoom] = [input.yaw * turning, input.pitch * turning, input.zoom];
    input.yaw = input.pitch = input.zoom = 0;
    this.fox.deeds.looked += Math.abs(yaw);
    return { yaw, pitch, zoom };
  }

  private standard(dt: number, hand: Hand): Shot {
    const { room } = this.scenery;
    if (this.mode === 'iso') return this.isometric(dt, hand);
    return room ? this.indoors(room, hand) : this.outdoors(dt, hand);
  }

  private indoors(room: Room, hand: Hand): Shot {
    const { focus, aspect } = this;
    this.roomYaw += hand.yaw;
    this.roomPitch = MathUtils.clamp(this.roomPitch + hand.pitch, 0.28, 1.2);
    this.roomZoom = MathUtils.clamp(this.roomZoom + hand.zoom * 0.06, 0.5, 1.15);
    const across = Math.abs(Math.sin(this.roomYaw));
    const [wide, deep] = [room.width * (1 - across) + room.depth * across, room.depth * (1 - across) + room.width * across];
    const span = (Math.max(wide / Math.max(aspect, 0.7), deep * 0.86) + 4.5) * this.roomZoom;
    const fov = aspect < 1 ? TALL_FOV : FOV;
    const close = 1 + (1 - this.roomZoom) * 1.2;
    return { x: focus.x * 0.4 * close, y: 1.35, z: focus.z * 0.35 * close - 0.3 * Math.cos(this.roomYaw), yaw: this.roomYaw, pitch: this.roomPitch, height: heightAt(span * 1.22, fov), fov };
  }

  private outdoors(dt: number, hand: Hand): Shot {
    const { fox, focus: { x, y, z }, aspect } = this;
    this.yaw += hand.yaw;
    this.pitch = MathUtils.clamp(this.pitch + hand.pitch, 0.06, 1.25);
    this.distance = MathUtils.clamp(this.distance + hand.zoom, 4, 24);
    this.comeBehind(dt);
    // La vitesse élargit la vue.
    const fov = (aspect < 1 ? TALL_FOV : FOV) + Math.min(14, Math.abs(fox.speed) * 0.42);
    const { yaw, pitch } = this;
    if (fox.ride) return { x, y: y + 1.6, z, yaw, pitch, height: heightAt(Math.max(this.distance, CARS[fox.ride.kind].bike ? 6.5 : 8.5), fov), fov };
    // En vol, un peu de recul : on voit la ville sous ses pattes.
    this.soar += ((fox.flying ? 1 : 0) - this.soar) * Math.min(1, dt * 1.8);
    return { x, y: y + 1.35, z, yaw, pitch, height: heightAt(this.leashed(dt, this.distance * (1 + this.soar * 0.35)), fov), fov };
  }

  /** Repasse doucement derrière le renard, sauf si l'on vient de tourner la caméra. */
  private comeBehind(dt: number): void {
    const { fox } = this;
    if (fox.pace <= 1.5 && Math.abs(fox.speed) <= 1.5) return;
    if (performance.now() - this.scenery.input.lastLook <= (fox.ride ? 900 : 1800)) return;
    const left = turnBetween(this.yaw, fox.heading + Math.PI);
    if (fox.ride || Math.abs(left) < 2.6) this.yaw += left * Math.min(1, dt * (fox.ride ? 3.2 : 0.75));
  }

  /** Dans le garage, la caméra reste entre ses murs au lieu de les traverser. */
  private leashed(dt: number, wanted: number): number {
    const room = roomFor(this.fox.position, this.focus.y + 1.35, this.yaw, this.pitch);
    this.leash += (Math.min(wanted, room) - this.leash) * Math.min(1, dt * (room < Infinity ? 12 : 5));
    // Dehors, le recul choisi s'applique tout de suite.
    if (room === Infinity && wanted - this.leash < 0.05) this.leash = wanted;
    return this.leash;
  }

  private isometric(dt: number, hand: Hand): Shot {
    const { focus, scenery: { room, input } } = this;
    this.isoYaw += hand.yaw;
    if (input.dragging) this.corner = nearestCorner(this.isoYaw);
    else this.isoYaw += turnBetween(this.isoYaw, this.corner) * Math.min(1, dt * 7);
    this.isoHeight = MathUtils.clamp(this.isoHeight + hand.zoom * 1.6, 9, 46);
    const tall = this.aspect < 1 ? 1.35 : 1;
    if (!room) return { x: focus.x, y: focus.y + 0.8, z: focus.z, yaw: this.isoYaw, pitch: ISO_PITCH, height: this.isoHeight * tall, fov: ISO_FOV };
    const span = (room.width + room.depth) * Math.SQRT1_2;
    return { x: focus.x * 0.3, y: 1, z: focus.z * 0.3, yaw: this.isoYaw, pitch: ISO_PITCH, height: Math.max(span / this.aspect, span * 0.58 + 3.4) * 1.08, fov: ISO_FOV };
  }
}

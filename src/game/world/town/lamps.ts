import { AdditiveBlending, CanvasTexture, Color, MeshBasicMaterial, PlaneGeometry, PointLight } from 'three';
import { at } from '../../core/kit';
import type { Point } from '../../core/nav';
import { LAMP_RECIPE } from '../recipes';
import { SECTOR, lean, sectorAt, type Placed } from '../sectors';
import type { Site } from './site';

/** Vraies lumières, pour les lampadaires les plus proches ; les autres n'ont que leur halo. */
const LIGHTS = 8;

interface Slot {
  light: PointLight;
  lamp: Point | null;
  power: number;
}

/** Tache de lumière, claire au milieu. */
function haloTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.35, '#8a8a8a');
  gradient.addColorStop(1, '#000000');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** Les lampadaires : chacun a son halo au sol, visible de loin ; les plus proches éclairent vraiment. */
export class Lamps {
  private readonly site: Site;
  private readonly posts = new Map<number, Point[]>();
  private readonly lights: Slot[];
  private nearestPosts: readonly Point[] = [];
  private postsAt = -Infinity;
  private readonly haloPlane = new PlaneGeometry(13, 13).rotateX(-Math.PI / 2);
  private readonly halo: MeshBasicMaterial;

  constructor(site: Site) {
    this.site = site;
    const texture = haloTexture();
    this.halo = new MeshBasicMaterial({ map: texture, color: new Color(0xffb14a), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    site.owned.push(texture, this.haloPlane, this.halo);
    this.lights = Array.from({ length: LIGHTS }, () => ({ light: new PointLight(0xffc46b, 0, 17, 1.4), lamp: null, power: 0 }));
    site.root.add(...this.lights.map(({ light }) => light));
  }

  light(places: readonly Placed[]): void {
    this.site.sow(LAMP_RECIPE, places);
    places.forEach((p) => this.post(p));
  }

  post(p: Point): void {
    const key = sectorAt(p.x, p.z);
    const list = this.posts.get(key);
    if (list) list.push(p);
    else this.posts.set(key, [p]);
  }

  /** Tous les lampadaires, pour vérifier qu'aucun n'en touche un autre. */
  get all(): readonly Point[] {
    return [...this.posts.values()].flat();
  }

  /** Le halo de chaque lampadaire du secteur, en un seul dessin. */
  haloes(sector: number): void {
    const { site } = this;
    const plane = this.haloPlane;
    const piece = { geometry: plane, light: plane, material: this.halo, shadow: false, glow: true };
    for (const { x, z } of this.posts.get(sector) ?? []) site.sectors.pools.add('halo', sector, lean(at(x, Math.max(site.ground(x, z), 0) + 0.12, z), site.slopeAt(x, z)), 4, () => piece);
  }

  shine(dt: number, time: number, player: Point): void {
    const night = this.site.kit.night.value;
    this.halo.opacity = night * 0.34;
    if (night < 0.05) {
      this.lights.forEach((slot) => { slot.light.intensity = slot.power = 0; });
      return;
    }
    if (time - this.postsAt > 0.25) {
      this.postsAt = time;
      this.nearestPosts = this.nearest(player);
    }
    const waiting = this.nearestPosts.filter((lamp) => !this.lights.some((slot) => slot.lamp === lamp));
    for (const slot of this.lights) {
      const kept = slot.lamp !== null && this.nearestPosts.includes(slot.lamp);
      slot.power = Math.max(0, Math.min(1, slot.power + (kept ? dt : -dt) * 1.6));
      // Une lampe s'éteint tout à fait avant de changer de place : rien ne saute.
      if (!kept && slot.power === 0) {
        slot.lamp = waiting.shift() ?? null;
        if (slot.lamp) slot.light.position.set(slot.lamp.x, this.site.ground(slot.lamp.x, slot.lamp.z) + 3.3, slot.lamp.z);
      }
      slot.light.intensity = night * 9 * slot.power;
    }
  }

  private nearest(player: Point): Point[] {
    const away = (p: Point) => Math.hypot(p.x - player.x, p.z - player.z);
    const keys = new Set([-SECTOR, 0, SECTOR].flatMap((dx) => [-SECTOR, 0, SECTOR].map((dz) => sectorAt(player.x + dx, player.z + dz))));
    return [...keys].flatMap((key) => this.posts.get(key) ?? []).sort((a, b) => away(a) - away(b)).slice(0, LIGHTS);
  }
}

import { MathUtils, Vector3, type Group } from 'three';
import { ARROW } from '../models/furniture';
import type { Spot } from '../world/zone';
import type { CameraRig } from './camera-rig';
import type { Fox } from './fox';
import type { Scenery } from './scenery';

/** À distance égale, une voiture puis une porte fermée passent après le reste. */
const SHY: Partial<Record<Spot['action']['type'], number>> = { plot: 1, drive: 0.6 };

/** Ce que l'on peut faire ici : le repère flottant, et la bulle posée sur l'objet. */
export class Prompter {
  spot: Spot | null = null;
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private readonly rig: CameraRig;
  private readonly screen: () => { width: number; height: number };
  private readonly marker: Group;
  private readonly at = new Vector3();
  private bubble: HTMLElement | null = null;

  constructor(fox: Fox, scenery: Scenery, rig: CameraRig, screen: () => { width: number; height: number }) {
    this.fox = fox;
    this.scenery = scenery;
    this.rig = rig;
    this.screen = screen;
    this.marker = scenery.kit.object(ARROW, { voxel: 0.09, sheltered: true }, 'arrow');
    this.marker.visible = false;
    scenery.scene.add(this.marker);
  }

  clear(): void {
    this.set(null);
  }

  /** Bulle d'action, à placer sur l'objet concerné à chaque image. */
  follow(element: HTMLElement | null): void {
    this.bubble = element;
    this.placeBubble();
  }

  /** `idle` : rien à proposer pour l'instant. `watching` : on regarde déjà quelque chose, le repère gênerait. */
  update({ idle, watching }: { idle: boolean; watching: boolean }): void {
    const best = this.nearest();
    this.set(idle ? null : best);
    this.marker.visible = best?.marker !== undefined && !watching && !this.fox.ride;
    if (best?.marker === undefined) return;
    this.marker.position.set(best.x, (best.y ?? 0) + best.marker + Math.sin(this.scenery.time * 4) * 0.1, best.z);
    this.marker.rotation.y = this.rig.shot.yaw;
  }

  placeBubble(): void {
    const { bubble, spot } = this;
    if (!bubble || !spot) return;
    const { width, height } = this.screen();
    const { x: px, z: pz } = spot.face ?? spot.surface ?? spot;
    const p = this.at.set(px, (spot.y ?? 0) + (spot.marker ?? 1.6) + 0.75, pz).project(this.rig.camera);
    const half = bubble.offsetWidth / 2 + 10;
    const x = MathUtils.clamp(((p.x + 1) / 2) * width, half, Math.max(half, width - half));
    const y = MathUtils.clamp(((1 - p.y) / 2) * height, 120, height - 24);
    bubble.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  private set(spot: Spot | null): void {
    if (spot === this.spot) return;
    this.spot = spot;
    this.scenery.events.onPrompt(spot?.action ?? null);
  }

  private nearest(): Spot | null {
    const { fox: { position: { x, y, z }, ride }, scenery } = this;
    let best: Spot | null = null;
    let score = Infinity;
    for (const spot of scenery.zone.spots) {
      const [dx, dz] = [spot.x - x, spot.z - z];
      if (Math.abs(dx) > spot.radius || Math.abs(dz) > spot.radius) continue;
      const distance = Math.hypot(dx, dz);
      if (distance > spot.radius || Math.abs((spot.y ?? 0) - y) > 2.5) continue;
      // Au volant, on ne s'arrête que devant le garage.
      if (ride && spot.action.type !== 'garage') continue;
      const value = distance / spot.radius + (SHY[spot.action.type] ?? 0);
      if (value >= score) continue;
      best = spot;
      score = value;
    }
    return best?.action.type === 'garage' ? scenery.town.garageSpot(ride !== null) : best;
  }
}

import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three';
import type { Colliders } from './colliders';

const REACH = 26;
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** Contours des obstacles autour du renard, pour la console. */
export class ColliderView {
  readonly object = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xff2fd0, depthTest: false, transparent: true }));
  private next = 0;

  constructor() {
    this.object.visible = false;
    this.object.frustumCulled = false;
    this.object.renderOrder = 1000;
  }

  update(time: number, colliders: Colliders, x: number, z: number): void {
    if (!this.object.visible || time < this.next) return;
    this.next = time + 0.25;
    const positions = colliders.around(x, z, REACH).flatMap((box) => {
      const corner = (sx: number, sz: number, y: number) => {
        const [lx, lz] = [sx * box.hx, sz * box.hz];
        return [box.x + lx * box.cos + lz * box.sin, y, box.z - lx * box.sin + lz * box.cos];
      };
      const corners = [0, box.top].flatMap((y) => [corner(-1, -1, y), corner(1, -1, y), corner(1, 1, y), corner(-1, 1, y)]);
      return EDGES.flatMap(([a, b]) => [...corners[a], ...corners[b]]);
    });
    this.object.geometry.dispose();
    this.object.geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}

/** Durée des dernières images, en millisecondes. */
export class FrameClock {
  private readonly spans: number[] = [];

  add(span: number): void {
    this.spans.push(span);
    if (this.spans.length > 240) this.spans.shift();
  }

  /** Images par seconde en moyenne, puis sur le centième le plus lent. */
  read(): { fps: number; low: number; worst: number } {
    if (this.spans.length === 0) return { fps: 0, low: 0, worst: 0 };
    const sorted = [...this.spans].sort((a, b) => b - a);
    const slow = sorted.slice(0, Math.max(1, Math.round(sorted.length / 100)));
    const mean = (list: readonly number[]) => list.reduce((sum, v) => sum + v, 0) / list.length;
    return { fps: 1000 / mean(sorted), low: 1000 / mean(slow), worst: sorted[0] };
  }
}

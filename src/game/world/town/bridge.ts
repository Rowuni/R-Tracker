import { Group } from 'three';
import type { Box } from '../../core/colliders';
import { cyl } from '../../core/model';
import { BRIDGE_NOTICE, BRIDGE_RAIL, BRIDGE_SPAN, bridgeBarrier, bridgeCables, bridgeGate } from '../../models/nature';
import { DECK_TOP } from '../layout';
import { LARGE, PROP } from '../recipes';
import type { Lamps } from './lamps';
import type { Site } from './site';

/** Le pont, et la barrière qui le ferme tant que l'autre île n'a rien à montrer. */
export class Bridge {
  private readonly site: Site;
  private readonly lamps: Lamps;
  private barrier: { groups: Group[]; boxes: Box[] } | null = null;

  constructor(site: Site, lamps: Lamps) {
    this.site = site;
    this.lamps = lamps;
  }

  build(): void {
    const { x, z, w, d } = this.site.layout.bridge;
    const spans = Math.round(w / BRIDGE_SPAN);
    const rails = Array.from({ length: spans }, (_, i) => x - w / 2 + ((i + 0.5) * w) / spans);
    this.site.scatter(BRIDGE_RAIL, 'bridge-rail', [-1, 1].flatMap((s) => rails.map((rx) => ({ x: rx, z: z + s * (d / 2 - 0.25), y: DECK_TOP }))), { ...PROP, solid: true });
    this.site.scatter([cyl(0, -4, 0, 1.5, 3.5, 1.5, 0x9a9da6)], 'bridge-pile', rails.filter((_, i) => i % 3 === 1).flatMap((rx) => [-1, 1].map((s) => ({ x: rx, z: z + s * 3.5 }))), LARGE);
    const span = d + 1.5;
    for (const s of [-1, 1]) {
      const group = this.site.put(bridgeGate(span), x + s * w * 0.21, z, 0, LARGE, 'bridge-gate');
      group.add(this.site.kit.object(bridgeCables(span), PROP, 'bridge-cables'));
      this.site.screens.add({ x: x + s * w * 0.21, z, hx: 1.5, hz: span / 2 + 1, bottom: 5.5, top: 11, show: (opacity, order) => this.site.kit.fade(group, opacity, order) });
      this.lamps.light([{ x: x + s * w * 0.4, z: z - 4.6, y: DECK_TOP }, { x: x + s * w * 0.1, z: z + 4.6, y: DECK_TOP }]);
    }
    if (!this.site.open) this.close();
  }

  /** Barrière à l'entrée du pont, côté ville, et le panneau qui dit pourquoi. */
  private close(): void {
    const { x, z, w, d } = this.site.layout.bridge;
    const at = x + w / 2 - 3;
    const notice = { x: at + 1.5, z: z + 3.6 };
    this.barrier = {
      groups: [this.site.put(bridgeBarrier(d), at, z, 0, LARGE, 'bridge-barrier', DECK_TOP), this.site.put(BRIDGE_NOTICE, notice.x, notice.z, Math.PI / 2, PROP, 'bridge-notice', DECK_TOP)],
      // Trop haut pour sauter par-dessus.
      boxes: [this.site.colliders.add(at, z, 0.75, d, DECK_TOP + 4), this.site.colliders.add(notice.x, notice.z, 0.4, 2.6, DECK_TOP + 3.8)],
    };
    this.site.setPassing('bridge', { id: 'bridge', x: at + 2.4, z, y: DECK_TOP, radius: 5.6, action: { type: 'bridge' }, marker: 2.6, face: { x: at, y: DECK_TOP + 1, z } });
  }

  /** Ouvre ou ferme le pont ; `animate` : la barrière part dans un nuage de poussière. */
  set(open: boolean, animate: boolean): void {
    if (open === this.site.open) return;
    this.site.open = open;
    if (!open) this.close();
    else if (this.barrier) {
      const { groups, boxes } = this.barrier;
      if (animate) for (const k of [-4, -2, 0, 2, 4]) this.site.effects.puff(groups[0].position.x, DECK_TOP + 0.8, groups[0].position.z + k, 0xe8dcc4, 10);
      groups.forEach((group) => this.site.root.remove(group));
      boxes.forEach((box) => this.site.colliders.remove(box));
      this.barrier = null;
      this.site.setPassing('bridge', null);
    }
    this.site.version++;
  }
}

import { describe, expect, it } from 'vitest';
import { ARRIVING, LEAVING, STOP_IDS, busAlong, doorAt, laneAt, stopsOf, waitingAt, type Timing } from './buses';
import { GARAGE_SITE, roomFor } from './hub';
import { createLayout } from './layout';

const layout = createLayout([4, 1]);
const total = ({ come, wait, go }: Timing) => come + wait + go;

describe('bus', () => {
  it('a un arrêt par destination du menu, et laisse la file dégagée', () => {
    const stops = stopsOf(layout);
    expect(stops.map((stop) => stop.id)).toEqual([...STOP_IDS]);
    for (const stop of stops) {
      const [wait, door, lane] = [waitingAt(stop), doorAt(stop), laneAt(stop, 0)];
      expect(stop.lane, stop.id).toBeGreaterThan(2);
      // Du trottoir à la porte, puis au milieu de la file : on ne traverse jamais le bus.
      const out = (p: { x: number; z: number }) => (p.x - stop.x) * Math.sin(stop.yaw) + (p.z - stop.z) * Math.cos(stop.yaw);
      expect(out(wait), stop.id).toBeLessThan(out(door));
      expect(out(door), stop.id).toBeLessThan(out(lane));
    }
  });

  it.each([['au départ', LEAVING], ['à l’arrivée', ARRIVING]])('%s : arrive sans reculer, attend devant l’abri, puis repart', (_, timing) => {
    const steps = Array.from({ length: 81 }, (__, i) => busAlong((total(timing) * i) / 80, timing));
    expect(steps[0]).toBe(-steps.at(-1)!);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]);
    expect(busAlong(timing.come + timing.wait / 2, timing)).toBe(0);
  });
});

describe('caméra du garage', () => {
  it('reste entre les murs, et reprend sa liberté dehors', () => {
    const inside = { x: GARAGE_SITE.x, z: GARAGE_SITE.z - 2 };
    for (const yaw of [Math.PI / 2, -Math.PI / 2, Math.PI]) expect(roomFor(inside, 0.8, yaw, 0.3)).toBeLessThan(6);
    expect(roomFor({ x: GARAGE_SITE.x, z: GARAGE_SITE.z + 4 }, 0.8, 0, 0.3)).toBe(Infinity);
  });
});

import { describe, expect, it } from 'vitest';
import { ISO_FOV, ISO_PITCH, aside, blend, distanceOf, ease, facing, heightAt, nearestCorner, positionOf, readable, screenRect, type Shot } from './shot';

const follow: Shot = { x: 0, y: 1, z: 0, yaw: 3, pitch: 0.4, height: 8, fov: 50 };
const iso: Shot = { x: 4, y: 0, z: 2, yaw: -3, pitch: ISO_PITCH, height: 20, fov: ISO_FOV };

describe('prises de vue', () => {
  it('place la caméra à la distance voulue', () => {
    const [x, y, z] = positionOf(iso);
    expect(Math.hypot(x - iso.x, y - iso.y, z - iso.z)).toBeCloseTo(distanceOf(iso));
    expect(heightAt(distanceOf(iso), iso.fov)).toBeCloseTo(iso.height);
  });

  it('passe d’une vue à l’autre par le plus court chemin', () => {
    expect(blend(follow, iso, 0)).toEqual(follow);
    expect(blend(follow, iso, 1).height).toBeCloseTo(iso.height);
    expect(Math.abs(blend(follow, iso, 0.5).yaw)).toBeCloseTo(Math.PI);
    expect([ease(-1), ease(0.5), ease(2)]).toEqual([0, 0.5, 1]);
  });

  it.each([16 / 9, 1, 0.6])('montre toute la page dans une fenêtre de rapport %s', (aspect) => {
    const surface = { x: 0, y: 2, z: 0, width: 4, height: 2.5, yaw: 0 };
    const screen = { width: 900 * aspect, height: 900 };
    const rect = screenRect(surface, facing(surface, aspect, 30).height, screen);
    expect(rect.left).toBeGreaterThan(0);
    expect(rect.top).toBeGreaterThan(0);
    expect(rect.width / rect.height).toBeCloseTo(1.6);
  });

  it('prend le carnet quand la page serait trop petite', () => {
    expect(readable({ left: 0, top: 0, width: 1200, height: 700 })).toBe(true);
    expect(readable({ left: 0, top: 0, width: 380, height: 450 })).toBe(false);
  });

  it('laisse la place d’un panneau, à droite ou en bas', () => {
    const front = { ...follow, yaw: 0 };
    expect(aside(front, 1.6).x).toBeGreaterThan(0);
    expect(aside(front, 0.6).y).toBeLessThan(front.y);
  });

  it('s’arrête sur un coin en vue isométrique', () => {
    expect(nearestCorner(0.7)).toBeCloseTo(Math.PI / 4);
    expect(nearestCorner(-0.1)).toBeCloseTo(-Math.PI / 4);
  });
});

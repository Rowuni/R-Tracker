import { describe, expect, it } from 'vitest';
import { box } from '../core/model';
import { mount } from './building-finish';

const wall = box(0, 0, 0, 10, 8, 4, 0xffffff);
const pane = (x: number, y: number, h: number) => ({ ...box(x, y, 2, 1, h, 0.5, 0x9fdcf0), glow: 'window' as const });
const sign = { width: 6, y: 4, z: 2.2 };

describe('enseigne', () => {
  it('retire les fenêtres qu’elle cacherait, et garde les autres', () => {
    const [behind, beside, under] = [pane(0, 4.2, 1), pane(4.4, 4.2, 1), pane(0, 1, 1)];
    const { model } = mount([wall, behind, beside, under], sign as Parameters<typeof mount>[1]);
    expect(model).not.toContain(behind);
    expect(model).toEqual(expect.arrayContaining([wall, beside, under]));
  });

  it('avance devant une corniche, au lieu de passer à travers', () => {
    const ledge = box(0, 4.4, 2, 9, 0.5, 1.5, 0xcccccc);
    const { sign: placed } = mount([wall, ledge], sign as Parameters<typeof mount>[1]);
    expect(placed.z).toBeGreaterThanOrEqual(2.75);
  });
});

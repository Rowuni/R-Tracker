import { describe, expect, it } from 'vitest';
import { niceMax, share } from './chart';

describe('niceMax', () => {
  it.each([
    [0, 4], [3, 4], [5, 6], [7, 8], [10, 10], [11, 20], [37, 40],
  ])('%i → %i', (input, expected) => {
    expect(niceMax(input)).toBe(expected);
  });
});

describe('share', () => {
  it('arrondit et gère le total nul', () => {
    expect(share(1, 3)).toBe(33);
    expect(share(2, 0)).toBe(0);
  });
});

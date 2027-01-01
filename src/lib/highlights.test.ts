import { describe, expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };
import { HIGHLIGHTS, HIGHLIGHTS_VERSION } from './highlights';

describe('nouveautés de la page À propos', () => {
  it('sont celles de la version en cours (à réécrire à chaque version x.y.0)', () => {
    expect(pkg.version.startsWith(`${HIGHLIGHTS_VERSION}.`)).toBe(true);
  });

  it('restent peu nombreuses, et mènent chacune à une page', () => {
    expect(HIGHLIGHTS.length).toBeGreaterThan(0);
    expect(HIGHLIGHTS.length).toBeLessThanOrEqual(5);
    for (const { to } of HIGHLIGHTS) expect(to).toMatch(/^\//);
  });
});

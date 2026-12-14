import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { PALETTES } from './theme';

const script = readFileSync(new URL('../../public/theme-init.js', import.meta.url), 'utf8');

function appliedPalette(stored: string | null): string | undefined {
  const attributes: Record<string, string> = {};
  runInNewContext(script, {
    document: {
      documentElement: {
        classList: { add: () => {} },
        setAttribute: (name: string, value: string) => {
          attributes[name] = value;
        },
      },
    },
    localStorage: { getItem: (key: string) => (key === 'r-tracker:palette' ? stored : 'light') },
  });
  return attributes['data-palette'];
}

describe('theme-init.js', () => {
  it.each(PALETTES)('applique la palette %s avant le premier rendu', (palette) => {
    expect(appliedPalette(palette)).toBe(palette);
  });

  it.each([null, '', 'Pas une palette'])('ignore la valeur %j', (value) => {
    expect(appliedPalette(value)).toBeUndefined();
  });
});

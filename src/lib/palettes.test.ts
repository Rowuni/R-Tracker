import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PALETTES, PALETTE_META, type Palette } from './theme';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

function variables(palette: Palette, mode: 'light' | 'dark'): Record<string, string> {
  const root = mode === 'dark' ? ':root.dark' : ':root';
  const selector = palette === 'ardoise' ? root : `${root}[data-palette='${palette}']`;
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return {};
  return Object.fromEntries([...css.slice(start, css.indexOf('}', start)).matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('palettes', () => {
  it('propose deux lignes de dix couleurs, toutes différentes', () => {
    expect(PALETTES).toHaveLength(20);
    for (const mode of ['light', 'dark'] as const) {
      expect(new Set(PALETTES.map((p) => PALETTE_META[p].swatch[mode])).size).toBe(20);
    }
  });

  it.each(PALETTES.flatMap((p) => [[p, 'light'], [p, 'dark']] as const))('%s (%s) : aperçu fidèle et textes lisibles', (palette, mode) => {
    const v = variables(palette, mode);
    expect(v.accent).toBe(PALETTE_META[palette].swatch[mode]);
    const pairs = [['fg', 'canvas'], ['fg', 'surface'], ['muted', 'canvas'], ['muted', 'surface'], ['accent', 'surface'], ['accent-fg', 'accent'], ['accent-fg', 'accent-hover']];
    for (const [text, background] of pairs) {
      expect(contrast(v[text], v[background]), `${text} sur ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

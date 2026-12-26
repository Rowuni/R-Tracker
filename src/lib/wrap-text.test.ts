import { describe, expect, it } from 'vitest';
import { wrapText } from './wrap-text';

/** Un caractère vaut une unité de large. */
const wrap = (text: string, width: number) => wrapText(text, width, (part) => [...part].length);

describe('wrapText', () => {
  it('garde sur une ligne un texte assez court', () => {
    expect(wrap('Dev → senior', 20)).toEqual(['Dev → senior']);
  });

  it('coupe entre les mots, sans espace en bout de ligne', () => {
    expect(wrap('Dev junior → senior', 10)).toEqual(['Dev junior', '→ senior']);
  });

  it('coupe un texte sans espaces, sans rien perdre', () => {
    const lines = wrap('株式会社サンプル東京本社', 5);
    expect(lines.every((line) => [...line].length <= 5)).toBe(true);
    expect(lines.join('')).toBe('株式会社サンプル東京本社');
  });

  it('ne sépare pas une parenthèse ou une ponctuation de son mot', () => {
    expect(wrap('東京 (Python)', 5)).toEqual(['東京', '(Pyth', 'on)']);
    expect(wrap('→ Lyon (Python)', 8)).toEqual(['→ Lyon', '(Python)']);
    expect(wrap('→ Lyon, Nice', 6)).toEqual(['→', 'Lyon,', 'Nice']);
  });

  it('coupe un mot plus long que la ligne', () => {
    expect(wrap('→ ABCDEFGHIJ', 4)).toEqual(['→', 'ABCD', 'EFGH', 'IJ']);
  });

  it('rend au moins un caractère par ligne, même trop large', () => {
    expect(wrap('株式', 0)).toEqual(['株', '式']);
  });
});

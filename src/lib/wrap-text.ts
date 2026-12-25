const segments = (text: string, granularity: 'word' | 'grapheme') =>
  Array.from(new Intl.Segmenter(undefined, { granularity }).segment(text), ({ segment }) => segment);

/** Une parenthèse ou une ponctuation reste avec son mot. */
function words(text: string): string[] {
  const result: string[] = [];
  for (const part of segments(text, 'word')) {
    const previous = result.at(-1) ?? '';
    const closes = /^[\p{Pe}\p{Pf}\p{Po}]+$/u.test(part) && /\S$/u.test(previous);
    if (closes || /[\p{Ps}\p{Pi}]$/u.test(previous)) result[result.length - 1] += part;
    else result.push(part);
  }
  return result;
}

/** Coupe entre les mots, y compris dans les écritures sans espaces ; un mot trop long est coupé à son tour. */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  const endLine = () => {
    if (line.trim() !== '') lines.push(line.trim());
    line = '';
  };
  const fits = (part: string) => measure((line + part).trim()) <= maxWidth;

  for (const word of words(text)) {
    if (!fits(word)) endLine();
    for (const part of fits(word) ? [word] : segments(word, 'grapheme')) {
      if (!fits(part)) endLine();
      line += part;
    }
  }
  endLine();
  return lines;
}

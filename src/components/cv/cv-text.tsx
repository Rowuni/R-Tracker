import type { ReactNode } from 'react';
import type { CvLine } from '@shared/cv/parse';
import type { CvIssue } from '@shared/cv/review';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { t, tt } from '@/lib/i18n';
import { HIGHLIGHTS } from './issue-style';

/** Surligne seulement les passages concernés. Le plus grave l'emporte là où deux remarques se croisent. */
function highlighted(text: string, index: number, issues: readonly CvIssue[]): ReactNode {
  const ranges = issues.flatMap(({ level, marks }) => marks.filter((mark) => mark.line === index).map(({ from = 0, to = text.length }) => ({ from, to, level })));
  const cuts = [...new Set([0, text.length, ...ranges.flatMap(({ from, to }) => [from, to])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => {
    const piece = text.slice(from, cuts[i + 1]);
    const range = ranges.find((r) => r.from <= from && r.to >= cuts[i + 1]);
    return range ? <mark key={from} className={cn('rounded px-0.5', HIGHLIGHTS[range.level])}>{piece}</mark> : piece;
  });
}

interface CvTextProps {
  lines: readonly CvLine[];
  words: number;
  issues: readonly CvIssue[];
  open: string | null;
  onSelect: (issue: CvIssue) => void;
}

/** Le CV tel qu'une machine le lit, dans l'ordre où elle le lit. */
export function CvText({ lines, words, issues, open, onSelect }: CvTextProps) {
  return (
    <div data-testid="cv-text" className="text-sm leading-relaxed text-fg">
      <p className="mb-3 text-muted">{t('Ce qu’une machine lit, dans cet ordre : {0}.', pluralize(words, 'mot'))}</p>
      {lines.map((line, index) => {
        const found = issues.filter(({ marks }) => marks.some((mark) => mark.line === index));
        const style = cn('break-words', line.heading && 'mt-4 mb-1 font-semibold');
        if (found.length === 0) return <p key={index} className={style}>{line.text}</p>;
        // Deux remarques sur la même ligne : un nouvel appui montre la suivante.
        const next = found[(found.findIndex(({ id }) => id === open) + 1) % found.length];
        return (
          <p key={index} data-line={index} className={cn('scroll-my-24', style)}>
            <button type="button" title={tt(next.title)} onClick={() => onSelect(next)} className="max-w-full cursor-pointer text-left">{highlighted(line.text, index, found)}</button>
          </p>
        );
      })}
    </div>
  );
}

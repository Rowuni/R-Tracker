import type { CvIssue, CvReview } from '@shared/cv/review';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { Card } from '../ui/card';

export const cvLineId = (index: number): string => `cv-line-${index}`;

/** Même pastille dans le texte et devant la remarque. */
export function IssueNumber({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[0.6875rem] font-semibold text-amber-950 dark:bg-amber-300', className)}>
      <span className="sr-only">{t('remarque')} </span>{n}
    </span>
  );
}

const numbersOf = (issues: readonly CvIssue[], line: number): number[] =>
  issues.flatMap((issue, i) => (issue.lines.includes(line) ? [i + 1] : []));

/** Le CV tel qu'une machine le lit, avec les passages à revoir surlignés. */
export function CvText({ review: { lines, issues } }: { review: CvReview }) {
  return (
    <Card className="flex max-h-[34rem] min-w-0 flex-col lg:absolute lg:inset-0 lg:max-h-none">
      <h2 className="px-5 pt-5 pb-3 font-display text-lg font-semibold text-fg sm:px-6 sm:pt-6">{t('Ce qu’une machine lit')}</h2>
      <div data-testid="cv-text" tabIndex={0} role="region" aria-label={t('Texte du CV')} className="min-h-0 overflow-y-auto border-t border-line px-5 py-4 text-sm leading-relaxed text-fg sm:px-6">
        {lines.map((line, index) => {
          const numbers = numbersOf(issues, index);
          return (
            <p key={index} id={cvLineId(index)} tabIndex={numbers.length > 0 ? -1 : undefined} className={cn('break-words outline-none', line.heading && 'mt-4 mb-1 font-semibold first:mt-0')}>
              {numbers.length > 0 ? <mark className="rounded bg-amber-200 px-1 text-amber-950 dark:bg-amber-300">{line.text}</mark> : line.text}
              {numbers.map((n) => <IssueNumber key={n} n={n} className="ml-1.5 align-middle" />)}
            </p>
          );
        })}
      </div>
    </Card>
  );
}

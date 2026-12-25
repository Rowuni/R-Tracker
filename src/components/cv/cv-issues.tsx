import { Check } from 'lucide-react';
import type { CvReview } from '@shared/cv/review';
import { t, tt } from '@/lib/i18n';
import { Card } from '../ui/card';
import { IssueNumber, cvLineId } from './cv-text';

function show(line: number): void {
  const element = document.getElementById(cvLineId(line));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  element?.focus({ preventScroll: true });
}

function heading(count: number): string {
  if (count === 0) return t('Rien à signaler');
  return count === 1 ? t('1 point à améliorer') : t('{0} points à améliorer', count);
}

export function CvIssues({ review: { issues, strengths } }: { review: CvReview }) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-fg">{heading(issues.length)}</h2>
      {issues.length > 0 && (
        <ol className="mt-2 divide-y divide-line">
          {issues.map((issue, i) => (
            <li key={issue.id} className="flex gap-3 py-3.5">
              <IssueNumber n={i + 1} className="mt-px" />
              <div className="min-w-0 text-sm">
                <p className="font-medium break-words text-fg">{tt(issue.title)}</p>
                <p className="mt-0.5 text-muted">{tt(issue.advice)}</p>
                {issue.lines.length > 0 && (
                  <button type="button" onClick={() => show(issue.lines[0])} aria-label={t('Voir dans le texte : {0}', tt(issue.title))} className="mt-1 text-xs font-medium text-fg underline underline-offset-2 hover:text-accent">
                    {t('Voir dans le texte')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-sm text-muted">
        {strengths.map((strength) => (
          <li key={strength.key} className="flex items-center gap-1.5"><Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden /> {tt(strength)}</li>
        ))}
      </ul>
    </Card>
  );
}

import type { AskedQuestion } from '@shared/questions';
import { t } from '@/lib/i18n';

const MAX_COMPANIES = 3;

export function QuestionList({ questions }: { questions: readonly AskedQuestion[] }) {
  return (
    <ul className="divide-y divide-line">
      {questions.map(({ question, count, companies }) => (
        <li key={question} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 text-sm">
          <span className="min-w-0 text-fg">{question}</span>
          <span className="text-xs text-muted">
            {count > 1 && <strong className="font-semibold text-fg">{t('{0} fois', count)}</strong>}{count > 1 && ' · '}
            {companies.slice(0, MAX_COMPANIES).join(', ')}{companies.length > MAX_COMPANIES && '…'}
          </span>
        </li>
      ))}
    </ul>
  );
}

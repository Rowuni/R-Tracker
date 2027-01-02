import { ChevronDown, EyeOff } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CvIssue, CvLevel } from '@shared/cv/review';
import type { Text } from '@shared/i18n';
import { cn } from '@/lib/cn';
import { t, tt } from '@/lib/i18n';
import { GROUPS, linesOf, type Group } from './issue-style';

const LEVELS: readonly CvLevel[] = ['danger', 'warning', 'tip'];
const ACTION = 'inline-flex items-center gap-1.5 text-xs font-medium hover:text-fg';

interface GroupBoxProps {
  group: Group;
  count: number;
  closed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function GroupBox({ group, count, closed, onToggle, children }: GroupBoxProps) {
  const { label, icon: Icon, frame, head, count: badge } = GROUPS[group];
  return (
    <section data-group={group} className={cn('overflow-hidden rounded-xl ring-1', frame)}>
      <h2>
        <button type="button" aria-expanded={!closed} onClick={onToggle} className={cn('flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm font-semibold transition-colors', head)}>
          <Icon className="size-4 shrink-0" aria-hidden />
          {label}
          <span className={cn('min-w-5 rounded-full px-1.5 text-center text-xs/5 tabular-nums', badge)}>{count}</span>
          <ChevronDown className={cn('ml-auto size-4 shrink-0 transition-transform', closed && '-rotate-90')} aria-hidden />
        </button>
      </h2>
      {!closed && children}
    </section>
  );
}

interface IssueRowProps {
  issue: CvIssue;
  open: boolean;
  /** Le CV n'est pas à côté sur un petit écran : un bouton y mène. */
  onToggle: () => void;
  onShow: (() => void) | null;
  onDismiss: () => void;
}

function IssueRow({ issue, open, onToggle, onShow, onDismiss }: IssueRowProps) {
  const several = linesOf(issue).length > 1;
  return (
    <li data-issue={issue.id} className="scroll-my-4">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left text-sm font-medium text-fg hover:bg-subtle/60">
        <span className="min-w-0 flex-1 break-words">{tt(issue.title)}</span>
        <ChevronDown className={cn('mt-0.5 size-4 shrink-0 text-muted transition-transform', !open && '-rotate-90')} aria-hidden />
      </button>
      {open && (
        <div className="px-3.5 pb-3 text-sm text-muted">
          <p className="break-words">{tt(issue.advice)}</p>
          <div className={cn('mt-2 flex flex-wrap gap-x-4 gap-y-1 empty:hidden', issue.level === 'danger' && !several && 'lg:hidden')}>
            {onShow && <button type="button" onClick={onShow} className={cn(ACTION, 'text-fg underline underline-offset-2', !several && 'lg:hidden')}>{several ? t('Passage suivant') : t('Voir dans le CV')}</button>}
            {issue.level !== 'danger' && <button type="button" onClick={onDismiss} className={ACTION}><EyeOff className="size-3.5" aria-hidden /> {t('Ignorer')}</button>}
          </div>
        </div>
      )}
    </li>
  );
}

interface CvAnalysisProps {
  issues: readonly CvIssue[];
  strengths: readonly Text[];
  /** Nombre de remarques que la personne a choisi d'ignorer. */
  dismissed: number;
  open: string | null;
  closed: ReadonlySet<Group>;
  canShow: (issue: CvIssue) => boolean;
  onToggle: (issue: CvIssue) => void;
  onToggleGroup: (group: Group) => void;
  onShow: (issue: CvIssue) => void;
  onDismiss: (issue: CvIssue) => void;
  onRestore: () => void;
}

export function CvAnalysis({ issues, strengths, dismissed, open, closed, canShow, onToggle, onToggleGroup, onShow, onDismiss, onRestore }: CvAnalysisProps) {
  const box = (group: Group, count: number) => ({ group, count, closed: closed.has(group), onToggle: () => onToggleGroup(group) });
  return (
    <div className="space-y-3">
      {issues.length === 0 && <p className="text-sm font-medium text-fg">{t('Rien à signaler')}</p>}
      {LEVELS.map((level) => ({ level, found: issues.filter((issue) => issue.level === level) })).filter(({ found }) => found.length > 0).map(({ level, found }) => (
        <GroupBox key={level} {...box(level, found.length)}>
          <ul className="divide-y divide-line">
            {found.map((issue) => (
              <IssueRow
                key={issue.id} issue={issue} open={issue.id === open} onToggle={() => onToggle(issue)}
                onShow={canShow(issue) ? () => onShow(issue) : null} onDismiss={() => onDismiss(issue)}
              />
            ))}
          </ul>
        </GroupBox>
      ))}
      {strengths.length > 0 && (
        <GroupBox {...box('good', strengths.length)}>
          <ul className="space-y-1 px-3.5 py-2.5 text-sm text-fg">
            {strengths.map((strength) => <li key={strength.key}>{tt(strength)}</li>)}
          </ul>
        </GroupBox>
      )}
      {dismissed > 0 && (
        <button type="button" onClick={onRestore} className={cn(ACTION, 'text-muted underline underline-offset-2')}>
          {dismissed === 1 ? t('Réafficher la remarque ignorée') : t('Réafficher les {0} remarques ignorées', dismissed)}
        </button>
      )}
    </div>
  );
}

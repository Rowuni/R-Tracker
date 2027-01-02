import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { StoredCv } from '@shared/cv/model';
import { reviewCv, type CvIssue } from '@shared/cv/review';
import type { SearchProfile } from '@shared/profile';
import { errorMessage } from '@/lib/api';
import { LANG, t } from '@/lib/i18n';
import { scrollBehavior } from '@/lib/motion';
import { useDismissCvIssues } from '@/lib/queries';
import { Card } from '../ui/card';
import { Segmented } from '../ui/misc';
import { CvAdvice } from './cv-advice';
import { CvAnalysis } from './cv-analysis';
import { CvSheets } from './cv-sheets';
import { CvText } from './cv-text';
import { linesOf, type Group } from './issue-style';

type Tab = 'analysis' | 'text' | 'ai';

/** Ce qu'il faut amener sous les yeux. Un nouvel objet à chaque demande, même pour le même endroit. */
interface Focus {
  line?: number;
  page?: number;
  issue?: string;
}

const isWide = (): boolean => window.matchMedia('(min-width: 64rem)').matches;

export function CvReport({ cv, profile }: { cv: StoredCv; profile: SearchProfile }) {
  const review = useMemo(() => reviewCv(cv, profile, LANG), [cv, profile]);
  const issues = useMemo(() => review.issues.filter(({ id, level }) => level === 'danger' || !cv.dismissed.includes(id)), [review, cv.dismissed]);
  const texts = useMemo(() => review.lines.map((line) => line.text), [review]);
  const [tab, setTab] = useState<Tab>('analysis');
  const [open, setOpen] = useState<string | null>(issues[0]?.id ?? null);
  const [closed, setClosed] = useState<ReadonlySet<Group>>(new Set());
  const [focus, setFocus] = useState<Focus | null>(null);
  const shown = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dismiss = useDismissCvIssues();
  const isWord = cv.pages === null;

  useEffect(() => {
    if (focus === null) return;
    const { line, page, issue } = focus;
    const selector = issue !== undefined ? `[data-issue="${issue}"]` : line !== undefined ? `[data-cv] [data-line="${line}"]` : `[data-page="${page}"]`;
    root.current?.querySelector(selector)?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }, [focus]);

  /** Un nouvel appui passe au passage suivant. */
  const show = (issue: CvIssue) => {
    const lines = linesOf(issue);
    if (lines.length === 0) return setFocus({ page: issue.page });
    const line = lines[(lines.indexOf(shown.current ?? -1) + 1) % lines.length];
    shown.current = line;
    setFocus({ line });
  };
  const toggle = (issue: CvIssue) => {
    shown.current = null;
    setOpen(issue.id === open ? null : issue.id);
    // Sur un petit écran, le CV est plus bas : y aller cacherait le conseil.
    if (issue.id !== open && isWide()) show(issue);
  };
  /** Depuis le CV ou son texte : la remarque s'ouvre dans l'analyse. */
  const select = (issue: CvIssue) => {
    setTab('analysis');
    setOpen(issue.id);
    setClosed(new Set([...closed].filter((group) => group !== issue.level)));
    setFocus({ issue: issue.id });
  };
  const toggleGroup = (group: Group) => setClosed(closed.has(group) ? new Set([...closed].filter((other) => other !== group)) : new Set([...closed, group]));
  const save = (dismissed: string[]) => dismiss.mutate({ id: cv.id, dismissed }, { onError: (error) => toast.error(errorMessage(error)) });

  const text = <CvText lines={review.lines} words={review.words} issues={issues} open={open} onSelect={select} />;
  const tabs: { value: Tab; label: string }[] = [
    { value: 'analysis', label: t('Analyse') },
    // Un document Word n'a pas d'image : son texte est déjà à gauche.
    ...(isWord ? [] : [{ value: 'text' as const, label: t('Texte lu') }]),
    { value: 'ai', label: t('Avis d’une IA') },
  ];
  return (
    <div ref={root} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_27rem]">
      <div data-cv className="order-last min-w-0 lg:order-none">
        {isWord
          ? (
            <Card className="p-5 sm:p-6">
              <p className="mb-3 text-sm text-muted">{t('Un document Word n’a pas d’aperçu. Importez-le en PDF pour le voir ici.')}</p>
              {text}
            </Card>
          )
          : <CvSheets cv={cv} issues={issues} lines={texts} open={open} onSelect={select} />}
      </div>
      <Card className={tab === 'text' ? 'min-w-0 p-4' : 'min-w-0 p-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-var(--titlebar)-3rem)] lg:overflow-y-auto'}>
        <Segmented<Tab> size="lg" label={t('Vue')} value={tab} options={tabs} onChange={setTab} />
        <div className="mt-4">
          {tab === 'analysis' && (
            <CvAnalysis
              issues={issues} strengths={review.strengths} dismissed={review.issues.length - issues.length} open={open} closed={closed}
              canShow={({ marks, page }) => marks.length > 0 || (page !== undefined && !isWord)}
              onToggle={toggle} onToggleGroup={toggleGroup} onShow={show} onDismiss={({ id }) => save([...cv.dismissed, id])} onRestore={() => save([])}
            />
          )}
          {tab === 'text' && text}
          {tab === 'ai' && <CvAdvice cv={cv} profile={profile} />}
        </div>
      </Card>
    </div>
  );
}

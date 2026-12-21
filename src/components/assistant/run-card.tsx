import { CircleAlert, CircleCheck, CircleSlash, FileText, Globe, ListChecks, Plus, Search, Square, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { AssistantState, RunStep, SearchRun, StepKind } from '@shared/assistant';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { useCancelSearch, useStartSearch } from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { t, tx } from '@/lib/i18n';

const STEP_ICONS: Record<StepKind, LucideIcon> = { brief: ListChecks, search: Search, read: Globe, add: Plus };
const VISIBLE_STEPS = 7;

function Steps({ steps, live }: { steps: readonly RunStep[]; live: boolean }) {
  const shown = steps.slice(-VISIBLE_STEPS);
  return (
    <ol className="relative space-y-2.5 border-l border-line pl-5" aria-label={t('Étapes')}>
      {shown.map((step, i) => {
        const Icon = STEP_ICONS[step.kind];
        const latest = live && i === shown.length - 1;
        return (
          <li key={`${step.at}-${i}`} className={cn('relative flex items-center gap-2.5 text-sm animate-fade-in', latest ? 'text-fg' : 'text-muted')}>
            <span
              className={cn(
                'absolute -left-[1.8rem] flex size-5 items-center justify-center rounded-full ring-4 ring-surface',
                step.kind === 'add' ? 'bg-accent text-accent-fg' : 'bg-subtle text-muted',
                latest && 'bg-accent/15 text-accent',
              )}
            >
              <Icon className="size-3" />
            </span>
            <span className="truncate" title={step.text}>{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

function useElapsed(since: string): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
}

function RunningView({ run }: { run: SearchRun }) {
  const cancel = useCancelSearch();
  const elapsed = useElapsed(run.startedAt);
  return (
    <div className="space-y-5" role="status">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-accent/8 p-4">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex size-3 rounded-full bg-accent" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">{t('Recherche en cours')}</p>
          <p className="text-xs text-muted">
            {elapsed}{run.added > 0 ? ` · ${pluralize(run.added, 'offre ajoutée', 'offres ajoutées')}` : t(' · comptez quelques minutes')}
          </p>
        </div>
        <Button size="sm" onClick={() => cancel.mutate()} disabled={cancel.isPending}><Square /> {t('Arrêter')}</Button>
      </div>
      {run.steps.length > 0 && <Steps steps={run.steps} live />}
      <p className="text-xs text-muted">{t('Vous pouvez changer de page : la recherche continue et les offres arrivent au fur et à mesure.')}</p>
    </div>
  );
}

const RESULTS = {
  done: { title: t('Recherche terminée'), icon: CircleCheck, tone: 'text-accent' },
  failed: { title: t('La recherche a échoué'), icon: CircleAlert, tone: 'text-rose-600 dark:text-rose-400' },
  cancelled: { title: t('Recherche arrêtée'), icon: CircleSlash, tone: 'text-muted' },
} as const;

function ResultView({ run }: { run: SearchRun }) {
  if (run.status === 'running') return null;
  const { title, icon: Icon, tone } = RESULTS[run.status];
  return (
    <div className="mb-5 rounded-xl bg-subtle/70 p-4 ring-1 ring-line" role={run.status === 'failed' ? 'alert' : 'status'}>
      <div className="flex flex-wrap items-center gap-3">
        <Icon className={cn('size-5 shrink-0', tone)} />
        <p className="min-w-0 flex-1 text-sm font-semibold text-fg">
          {title} : {run.added === 0 ? t('aucune offre ajoutée') : pluralize(run.added, 'offre ajoutée', 'offres ajoutées')}
        </p>
        {run.added > 0 && <Link to="/tri" className={buttonClasses('primary', 'sm')}>{t('Trier les offres')}</Link>}
      </div>
      {run.error && <p className="mt-2 text-sm break-words text-fg">{run.error}</p>}
      {run.summary && (
        <details className="mt-2 group">
          <summary className="cursor-pointer text-xs font-medium text-muted hover:text-fg">{t('Bilan de l’IA')}</summary>
          <p className="mt-2 max-h-56 overflow-y-auto text-sm break-words whitespace-pre-wrap text-muted">{run.summary}</p>
        </details>
      )}
    </div>
  );
}

export function RunPanel({ state, offerCount }: { state: AssistantState; offerCount: number }) {
  const start = useStartSearch();
  const { run, cliAvailable, cliPath } = state;
  if (run?.status === 'running') return <RunningView run={run} />;
  return (
    <>
      {run && <ResultView run={run} />}
      {cliAvailable ? (
        <div className="space-y-3">
          <p className="max-w-2xl text-sm text-muted">
            {tx('Claude Code cherche sur le web d’après votre profil et dépose jusqu’à {0} offres dans {1}, sans doublon. Rien à copier ni à importer.', offerCount, <strong className="text-fg">{t('Offres à trier')}</strong>)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant={run && run.added > 0 ? 'secondary' : 'primary'} onClick={() => start.mutate()} disabled={start.isPending} className="h-10 px-4">
              <Search /> {run ? t('Relancer une recherche') : t('Lancer la recherche')}
            </Button>
            <p className="text-xs text-muted">{t('Utilise votre compte Claude Code et son quota.')}</p>
          </div>
          <p className="max-w-2xl text-xs text-muted">
            {t('Votre profil est envoyé à Anthropic, et l’agent lit des pages web écrites par des inconnus : n’écrivez rien de confidentiel dans le profil.')}
            {cliPath && <span className="mt-1 block break-all">{t('Programme lancé : {0}', cliPath)}</span>}
          </p>
        </div>
      ) : (
        <p className="flex items-start gap-2 text-sm text-muted">
          <FileText className="mt-0.5 size-4 shrink-0" />
          <span>
            {tx('Nécessite Claude Code, qui n’a pas été trouvé sur cet ordinateur. {0} puis relancez l’application, ou utilisez un prompt avec l’IA de votre choix.', <a href="https://code.claude.com/docs/en/setup" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">{t('L’installer')}</a>)}
          </span>
        </p>
      )}
    </>
  );
}

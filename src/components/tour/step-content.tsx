import { ArrowLeft, ArrowRight, MousePointerClick, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';
import { STEPS, type TourContext } from './steps';

interface StepContentProps {
  index: number;
  ctx: TourContext;
  /** L'action demandée est faite, ou l'étape n'en demande pas. */
  done: boolean;
  onGo: (index: number) => void;
  onFix: () => void;
  onFinish: () => void;
}

/** Le contenu de la bulle : progression, texte, action attendue et boutons. */
export function StepContent({ index, ctx, done, onGo, onFix, onFinish }: StepContentProps) {
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const hint = step.action && (typeof step.action.hint === 'function' ? step.action.hint(ctx) : step.action.hint);
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{t('Étape {0} sur {1}', index + 1, STEPS.length)}</p>
        <button type="button" onClick={onFinish} className="-m-1 rounded-md p-1 text-muted hover:bg-subtle hover:text-fg" aria-label={t('Quitter la visite')}>
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
      </div>
      <h2 id="tour-title" className="mt-4 font-display text-lg font-semibold tracking-tight text-fg">{step.title}</h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted">{typeof step.body === 'function' ? step.body(ctx) : step.body}</div>
      {hint && (
        <p className={cn('mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm', done ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-accent/10 text-fg')}>
          <MousePointerClick className="size-4 shrink-0" /> {done ? t('Bravo !') : hint}
        </p>
      )}
      {step.fix?.when(ctx) && (
        <Button size="sm" variant="ghost" className="mt-2 -ml-2.5 text-accent" onClick={onFix}>{step.fix.label(ctx)}</Button>
      )}
      <div className="mt-5 flex items-center justify-between gap-2">
        {index === 0
          ? <Button variant="ghost" onClick={onFinish}>{t('Plus tard')}</Button>
          : <Button variant="ghost" onClick={() => onGo(index - 1)}><ArrowLeft /> {t('Précédent')}</Button>}
        {last && <Button variant="primary" onClick={onFinish}>{t('Terminer')}</Button>}
        {!last && step.action && !done && <Button onClick={() => onGo(index + 1)}>{t('Passer cette étape')}</Button>}
        {!last && (!step.action || done) && (
          <Button variant="primary" onClick={() => onGo(index + 1)}>{index === 0 ? t('Commencer') : t('Suivant')} <ArrowRight /></Button>
        )}
      </div>
    </>
  );
}

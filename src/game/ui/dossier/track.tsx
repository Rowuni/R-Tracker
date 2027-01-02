import type { Phase } from '@shared/pipeline';
import type { Application, ApplicationEvent } from '@shared/schema';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { usePipeline } from '@/lib/queries';
import { PHASE_ICONS } from '../../world/tones';
import { PixelIcon } from '../pixels';
import { STAGES, reachedPhase } from '../stages';

/** Le chemin parcouru, étape par étape. */
export function Track({ app, events }: { app: Application; events: readonly ApplicationEvent[] }) {
  const pipeline = usePipeline();
  const phase = pipeline.phaseOf(app.status);
  const stopped = !STAGES.includes(phase);
  const reached = STAGES.indexOf(reachedPhase(app, events, pipeline));
  // Arrêtée, elle n'ira pas plus loin : le chemin finit là où elle en était.
  const shown = STAGES.filter((id, i) => (stopped ? i === reached || (i < reached && pipeline.inPhase(id).length > 0) : id === phase || pipeline.inPhase(id).length > 0));
  const stage = (id: Phase, label: string, state: 'done' | 'now' | 'next' | 'end') => (
    <li key={id} aria-current={state === 'now' || state === 'end' ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center not-first:before:absolute not-first:before:top-[1.35rem] not-first:before:right-1/2 not-first:before:h-1 not-first:before:w-full not-first:before:bg-(--g-line) data-reached:not-first:before:bg-(--g-ink)" data-reached={state === 'next' ? undefined : ''}>
      <span className={cn('relative z-10 flex size-12 items-center justify-center border-3', state === 'next' ? 'border-(--g-line) bg-(--g-paper)' : 'border-(--g-ink) bg-white', state === 'now' && 'bg-(--g-orange)', state === 'end' && 'bg-[#ffd9cc]')}>
        <PixelIcon id={PHASE_ICONS[id]} className={cn('size-8', state === 'next' && 'opacity-35 grayscale')} />
      </span>
      <span className={cn('w-full truncate px-0.5 text-sm leading-tight', state === 'now' || state === 'end' ? 'font-bold' : 'text-(--g-dim)')} title={label}>{label}</span>
    </li>
  );
  return (
    <ol aria-label={t('Avancement')} className="flex">
      {shown.map((id) => {
        const at = STAGES.indexOf(id);
        const state = id === phase ? 'now' : at <= reached ? 'done' : 'next';
        return stage(id, pipeline.get(state === 'now' ? app.status : pipeline.first(id).id).label, state);
      })}
      {stopped && stage(phase, pipeline.get(app.status).label, 'end')}
    </ol>
  );
}

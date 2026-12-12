import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Liste d'étapes numérotées, à suivre dans l'ordre. */
export function Steps({ children, className }: { children: ReactNode; className?: string }) {
  return <ol className={cn('space-y-5', className)}>{children}</ol>;
}

interface StepProps {
  n: number;
  title: ReactNode;
  children?: ReactNode;
}

export function Step({ n, title, children }: StepProps) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3">
      <span className="flex size-7 items-center justify-center rounded-full bg-accent/12 text-xs font-semibold text-accent" aria-hidden>{n}</span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-semibold text-fg">{title}</p>
        {children && <div className="mt-1.5 space-y-3 text-sm text-muted">{children}</div>}
      </div>
    </li>
  );
}

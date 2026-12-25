import { cn } from '@/lib/cn';
import type { HTMLAttributes, ReactNode } from 'react';
import { Hint } from './field';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl bg-surface ring-1 ring-line', className)} {...props} />;
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Précision utile mais secondaire, dans une infobulle à côté du titre. */
  hint?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, hint, action, className }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-4 pb-3', className)}>
      <div className="min-w-0">
        <div className="relative flex items-center gap-1.5 text-muted">
          <h2 className="text-sm font-semibold text-fg">{title}</h2>
          {hint && <Hint text={hint} />}
        </div>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />;
}

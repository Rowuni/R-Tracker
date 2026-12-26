import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ExportOptionProps {
  icon: ReactNode;
  /** Couleur de l'icône, pour reconnaître un format. */
  tone?: string;
  title: string;
  description: string;
  onClick: () => void;
}

export function ExportOption({ icon, tone = 'bg-accent/10 text-accent', title, description, onClick }: ExportOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 ring-line transition hover:bg-subtle hover:ring-accent/40"
    >
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-5', tone)}>{icon}</span>
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </button>
  );
}

import type { ReactNode } from 'react';

interface ExportOptionProps {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}

export function ExportOption({ icon, title, description, onClick }: ExportOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 ring-line transition hover:bg-subtle hover:ring-accent/40"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent [&_svg]:size-5">{icon}</span>
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </button>
  );
}

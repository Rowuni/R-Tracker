import type { ReactNode } from 'react';

interface SettingRowProps {
  label: ReactNode;
  /** Champ que nomme le libellé. */
  htmlFor?: string;
  /** Seulement ce que le libellé ne dit pas. */
  hint?: ReactNode;
  children: ReactNode;
}

/** Libellé à gauche, réglage à droite, comme un Switch. */
export function SettingRow({ label, htmlFor, hint, children }: SettingRowProps) {
  const Label = htmlFor ? 'label' : 'span';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-36">
        <Label htmlFor={htmlFor} className="block text-sm font-medium text-fg">{label}</Label>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

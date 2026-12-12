import type { ReactNode } from 'react';

interface StatTileProps {
  label: string;
  value: string;
  detail?: ReactNode;
}

/** Chiffre clé, à placer dans une <dl>. */
export function StatTile({ label, value, detail }: StatTileProps) {
  return (
    <div className="bg-surface p-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight text-fg">{value}</dd>
      {detail && <dd className="mt-1 text-xs text-muted">{detail}</dd>}
    </div>
  );
}

import { useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';

interface LimitedListProps<T> {
  items: readonly T[];
  max: number;
  render: (item: T) => ReactNode;
  className?: string;
}

/** Les premiers éléments, puis le reste à la demande. */
export function LimitedList<T>({ items, max, render, className }: LimitedListProps<T>) {
  const [all, setAll] = useState(false);
  const hidden = items.length - max;
  return (
    <>
      <ul className={className}>{(all ? items : items.slice(0, max)).map(render)}</ul>
      {hidden > 0 && !all && (
        <Button variant="ghost" size="sm" className="mx-3 mt-1" onClick={() => setAll(true)}>{t('Afficher {0} de plus', hidden)}</Button>
      )}
    </>
  );
}

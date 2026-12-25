import { cn } from '@/lib/cn';
import { ArrowDown, ArrowUp, ArrowUpDown, BellRing, ChevronRight } from 'lucide-react';
import { memo, useState, type ReactNode } from 'react';
import type { Reminder } from '@shared/rules';
import type { Application } from '@shared/schema';
import type { SortKey, SortState } from '@/lib/filters';
import { formatDate, formatDue, formatRelative } from '@/lib/format';
import { Button } from '../ui/button';
import { Stars } from '../ui/stars';
import { OfferLink } from './offer-link';
import { StatusBadge } from './status-badge';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
interface TableProps {
  apps: readonly Application[];
  reminders: ReadonlyMap<string, Reminder>;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  sort: SortState;
  onSort: (key: SortKey) => void;
  onOpen: (id: string) => void;
}

function SortHeader({ label, k, sort, onSort, className }: { label: string; k: SortKey; sort: SortState; onSort: (k: SortKey) => void; className?: string }) {
  const Icon = sort.key !== k ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={cn('px-3 py-2.5 text-left font-medium whitespace-nowrap', className)} aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1 hover:text-fg">
        {label}
        <Icon className={cn('size-3', sort.key !== k && 'opacity-40')} />
      </button>
    </th>
  );
}

function Cell({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('px-3 py-3 align-middle', className)}>{children}</td>;
}

interface RowProps {
  app: Application;
  reminder?: Reminder;
  selected: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

const Row = memo(function Row({ app, reminder, selected, onToggle, onOpen }: RowProps) {
  return (
    <tr
      onClick={() => onOpen(app.id)}
      className={cn('cursor-pointer transition hover:bg-subtle/60', selected && 'bg-accent/5')}
    >
      <Cell className="w-10">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(app.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={t('Sélectionner {0}', app.company)}
          className="size-4 accent-[var(--accent)]"
        />
      </Cell>
      <Cell>
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(app.id); }} className="text-left font-medium text-fg">{app.company}</button>
        <p className="max-w-xs truncate text-xs text-muted">{app.position}</p>
      </Cell>
      <Cell className="hidden max-w-40 sm:table-cell">
        {app.url && <OfferLink url={app.url} className="-ml-1.5 max-w-full text-xs" />}
      </Cell>
      <Cell><StatusBadge status={app.status} /></Cell>
      <Cell className="hidden text-muted lg:table-cell">
        {app.location}
        {app.workMode && WORK_MODE_LABELS[app.workMode] !== app.location && <span className="block text-xs">{WORK_MODE_LABELS[app.workMode]}</span>}
      </Cell>
      <Cell className="hidden text-muted xl:table-cell">{app.source}</Cell>
      <Cell className="whitespace-nowrap text-muted">
        {app.appliedAt && <span title={formatDate(app.appliedAt)}>{formatRelative(app.appliedAt)}</span>}
      </Cell>
      <Cell className="hidden md:table-cell">
        {reminder ? (
          <span className={cn('inline-flex items-center gap-1 text-xs font-medium', reminder.overdueDays >= 0 ? 'text-amber-600 dark:text-amber-300' : 'text-muted')}>
            {reminder.overdueDays >= 0 && <BellRing className="size-3" />}
            <span title={reminder.reason}>
              {reminder.kind === 'follow_up' ? t('À relancer') : formatDue(reminder)}
            </span>
          </span>
        ) : app.nextActionAt && (
          <span className="text-xs text-muted">{formatDate(app.nextActionAt)}</span>
        )}
      </Cell>
      <Cell><Stars value={app.interest} size="xs" /></Cell>
      <Cell className="w-8 pl-0"><ChevronRight className="size-4 text-muted" aria-hidden /></Cell>
    </tr>
  );
});

/** Au-delà, la page se charge lentement. */
const PAGE_SIZE = 100;

export function ApplicationsTable({ apps, reminders, selected, onToggle, onToggleAll, sort, onSort, onOpen }: TableProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const hidden = apps.length - limit;
  const allSelected = apps.length > 0 && apps.every((a) => selected.has(a.id));
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface ring-1 ring-line">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-line bg-subtle/50 text-xs text-muted">
          <tr>
            <th className="w-10 px-3 py-2.5">
              <input type="checkbox" checked={allSelected} onChange={onToggleAll} aria-label={t('Tout sélectionner')} className="size-4 accent-[var(--accent)]" />
            </th>
            <SortHeader label={t('Entreprise')} k="company" sort={sort} onSort={onSort} />
            <th className="hidden px-3 py-2.5 text-left font-medium sm:table-cell">{t('Offre')}</th>
            <SortHeader label={t('Statut')} k="status" sort={sort} onSort={onSort} />
            <th className="hidden px-3 py-2.5 text-left font-medium lg:table-cell">{t('Lieu')}</th>
            <th className="hidden px-3 py-2.5 text-left font-medium xl:table-cell">{t('Source')}</th>
            <SortHeader label={t('Candidature')} k="appliedAt" sort={sort} onSort={onSort} />
            <SortHeader label={t('Prochaine action')} k="nextActionAt" sort={sort} onSort={onSort} className="hidden md:table-cell" />
            <SortHeader label={t('Intérêt')} k="interest" sort={sort} onSort={onSort} />
            <td className="w-8" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {apps.slice(0, limit).map((app) => (
            <Row key={app.id} app={app} reminder={reminders.get(app.id)} selected={selected.has(app.id)} onToggle={onToggle} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
      {hidden > 0 && (
        <div className="border-t border-line p-2 text-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit(limit + PAGE_SIZE)}>
            {t('Afficher {0} de plus ({1} restantes)', Math.min(hidden, PAGE_SIZE), hidden)}
          </Button>
        </div>
      )}
    </div>
  );
}

import { cn } from '@/lib/cn';
import { CircleAlert, CircleCheck, Copy, TriangleAlert } from 'lucide-react';
import type { RowResult } from '@shared/import/mapping';
import { formatDate } from '@/lib/format';
import { StatusBadge } from '../applications/status-badge';
import { Stars } from '../ui/stars';
import { t } from '@/lib/i18n';

const MAX_PREVIEW = 100;

function RowState({ row, skipDuplicates }: { row: RowResult; skipDuplicates: boolean }) {
  if (row.errors.length > 0) return <CircleAlert className="size-4 text-rose-500" aria-label={t('Erreur')} />;
  if (row.duplicate && skipDuplicates) return <Copy className="size-4 text-muted" aria-label={t('Doublon ignoré')} />;
  if (row.warnings.length > 0 || row.duplicate) return <TriangleAlert className="size-4 text-amber-500" aria-label={t('Avertissement')} />;
  return <CircleCheck className="size-4 text-emerald-500" aria-label={t('Prête')} />;
}

export function PreviewTable({ rows, skipDuplicates }: { rows: readonly RowResult[]; skipDuplicates: boolean }) {
  const shown = rows.slice(0, MAX_PREVIEW);
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-line">
      <div className="max-h-[480px] overflow-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="sticky top-0 z-10 bg-subtle text-xs text-muted">
            <tr>
              <th className="w-12 px-3 py-2 text-left font-medium">#</th>
              <th className="w-8 px-1 py-2" />
              <th className="px-3 py-2 text-left font-medium">{t('Entreprise / poste')}</th>
              <th className="px-3 py-2 text-left font-medium">{t('Statut')}</th>
              <th className="px-3 py-2 text-left font-medium">{t('Candidature')}</th>
              <th className="px-3 py-2 text-left font-medium">{t('Intérêt')}</th>
              <th className="px-3 py-2 text-left font-medium">{t('Remarques')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-surface">
            {shown.map((row) => {
              const skipped = row.data === null || (row.duplicate && skipDuplicates);
              return (
                <tr key={row.rowNumber} className={cn(skipped && 'bg-subtle/40 text-muted')}>
                  <td className="px-3 py-2 text-xs text-muted tabular-nums">{row.rowNumber}</td>
                  <td className="px-1 py-2"><RowState row={row} skipDuplicates={skipDuplicates} /></td>
                  <td className="px-3 py-2">
                    <p className={cn('font-medium', skipped ? 'text-muted' : 'text-fg')}>{row.data?.company ?? '-'}</p>
                    <p className="max-w-xs truncate text-xs text-muted">{row.data?.position || ''}</p>
                  </td>
                  <td className="px-3 py-2">{row.data?.status && <StatusBadge status={row.data.status} />}</td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap text-muted">{formatDate(row.data?.appliedAt)}</td>
                  <td className="px-3 py-2">{row.data && <Stars value={row.data.interest ?? 3} size="xs" />}</td>
                  <td className="px-3 py-2 text-xs">
                    {row.errors.map((e) => <p key={e} className="text-rose-600 dark:text-rose-400">{e}</p>)}
                    {row.duplicate && (
                      <p className="text-muted">{t('Doublon (même entreprise, poste et lieu){0}', skipDuplicates ? t(', ignoré') : '')}</p>
                    )}
                    {row.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-300">{w}</p>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > MAX_PREVIEW && (
        <p className="border-t border-line bg-subtle/50 px-3 py-2 text-xs text-muted">
          {t('Aperçu limité aux {0} premières lignes ({1} au total).', MAX_PREVIEW, rows.length)}
        </p>
      )}
    </div>
  );
}

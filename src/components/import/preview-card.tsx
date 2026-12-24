import { CircleCheck } from 'lucide-react';
import type { ImportState } from '@/hooks/use-import';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { StatusSelect } from '../applications/status-badge';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { PreviewTable } from './preview-table';

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-xl bg-subtle/60 px-4 py-3">
      <p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

type PreviewCardProps = Pick<
  ImportState,
  'rows' | 'counts' | 'defaultStatus' | 'setChosenStatus' | 'skipDuplicates' | 'setSkipDuplicates' | 'canImport' | 'runImport'
>;

export function PreviewCard({
  rows, counts, defaultStatus, setChosenStatus, skipDuplicates, setSkipDuplicates, canImport, runImport,
}: PreviewCardProps) {
  return (
    <Card>
      <CardHeader title={t('Aperçu')} description={t('Les valeurs sont normalisées : statuts, dates (JJ/MM/AAAA, Excel…), liens, notes d’intérêt.')} />
      <CardBody className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat value={counts.ready} label={t('prêtes à importer')} tone="text-emerald-600 dark:text-emerald-400" />
          <Stat value={counts.duplicates} label={t('doublons détectés')} tone="text-fg" />
          <Stat value={counts.warnings} label={t('avec avertissements')} tone="text-amber-600 dark:text-amber-400" />
          <Stat value={counts.errors} label={t('en erreur (ignorées)')} tone="text-rose-600 dark:text-rose-400" />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <label className="flex items-center gap-2 text-fg">
            {t('Statut si non renseigné :')}
            <StatusSelect value={defaultStatus} onChange={setChosenStatus} className="h-8 w-auto text-xs" />
          </label>
          <label className="flex items-center gap-2 text-fg">
            <input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            {t('Ignorer les doublons (même entreprise, poste et lieu)')}
          </label>
        </div>
        <PreviewTable rows={rows} skipDuplicates={skipDuplicates} />
        <div className="flex flex-wrap items-center justify-end gap-3">
          {counts.ready > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <CircleCheck className="size-4 text-emerald-500" /> {pluralize(counts.ready, 'candidature sera ajoutée', 'candidatures seront ajoutées')}
            </p>
          )}
          <Button variant="primary" onClick={runImport} disabled={!canImport}>
            {t('Importer {0}', counts.ready > 0 ? counts.ready : '')}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

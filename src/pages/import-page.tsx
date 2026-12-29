import { ArrowLeft, ArrowRight, CircleCheck, Download, Inbox, Info, Upload } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ExportView } from '@/components/export/export-view';
import { MappingCard } from '@/components/import/mapping-card';
import { PreviewCard } from '@/components/import/preview-card';
import { SourcePicker } from '@/components/import/source-picker';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/misc';
import { PageTabs, type PageTab } from '@/components/ui/page-tabs';
import { useImport, type ImportResult } from '@/hooks/use-import';
import { pluralize } from '@/lib/format';
import { t, tx } from '@/lib/i18n';

type View = 'import' | 'export';

const TABS: readonly PageTab<View>[] = [
  { value: 'import', label: t('Importer'), detail: t('Un tableau de suivi, ou la réponse de votre IA'), icon: Upload },
  { value: 'export', label: t('Exporter'), detail: t('Relevé France Travail, Excel, CSV, JSON'), icon: Download },
];

function DoneView({ result, onRestart }: { result: ImportResult; onRestart: () => void }) {
  const sorting = result.toSort > 0;
  return (
    <Card className="mx-auto max-w-lg p-8 text-center">
      <CircleCheck className="mx-auto mb-4 size-10 text-accent" />
      <h2 className="text-lg font-semibold text-fg">{t('Import terminé')}</h2>
      <p className="mt-1 text-sm text-muted">
        {pluralize(result.created, 'candidature importée', 'candidatures importées')}
        {result.skipped > 0 && `, ${pluralize(result.skipped, 'doublon ignoré', 'doublons ignorés')}`}.
      </p>
      {sorting && (
        <div className="mt-6 rounded-xl bg-accent/8 p-4 ring-1 ring-accent/20">
          <p className="flex items-center justify-center gap-2 text-sm font-medium text-fg">
            <Inbox className="size-4 text-accent" /> {result.toSort === 1 ? t('Une offre vous attend dans « Offres à trier ».') : t('{0} offres vous attendent dans « Offres à trier ».', result.toSort)}
          </p>
          <Link to="/tri" autoFocus className={buttonClasses('primary', 'md', 'mt-3')}>{t('Trier les offres maintenant')} <ArrowRight /></Link>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to="/pipeline" className={buttonClasses(sorting ? 'secondary' : 'primary')}>{t('Voir le pipeline')}</Link>
        <Button variant="ghost" onClick={onRestart}>{t('Importer un autre fichier')}</Button>
      </div>
    </Card>
  );
}

function BackupNotice() {
  return (
    <div className="flex gap-3 rounded-xl bg-sky-500/10 p-4 text-sm text-sky-800 ring-1 ring-sky-500/20 dark:text-sky-200">
      <Info className="mt-0.5 size-4 shrink-0" />
      <p>
        {tx('Ce fichier est une {0}. Pour tout restaurer avec l’historique, passez par {1}. Ici, seules les candidatures seront ajoutées.', <strong>{t('sauvegarde complète')}</strong>, <Link to="/parametres#sauvegardes" className="font-medium underline">{t('Paramètres → Restaurer')}</Link>)}
      </p>
    </div>
  );
}

export function ImportPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('vue') === 'export' ? 'export' : 'import';
  const state = useImport();
  const { source, result, restart } = state;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Importer / Exporter')}
        actions={view === 'import' && source && !result && <Button variant="ghost" onClick={restart}><ArrowLeft /> {t('Changer de fichier')}</Button>}
      />

      <PageTabs value={view} tabs={TABS} onChange={(vue) => setParams(vue === 'import' ? {} : { vue })} />

      {/* Masqués, pas retirés : changer d'onglet garde la saisie et l'import en cours. */}
      <div hidden={view === 'import'}><ExportView /></div>
      <div hidden={view === 'export'}>
        {result ? (
          <DoneView result={result} onRestart={restart} />
        ) : !source ? (
          <SourcePicker onFile={state.onFile} onPaste={state.onPaste} busy={state.busy} />
        ) : (
          <div className="space-y-5">
            {source.table.isBackup && <BackupNotice />}
            <MappingCard source={source} mapping={state.mapping} onChange={state.setMapping} onSheet={state.onSheet} />
            <PreviewCard {...state} />
          </div>
        )}
      </div>
    </div>
  );
}

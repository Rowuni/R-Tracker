import { ArrowLeft, ArrowRight, CircleCheck, Download, FileSpreadsheet, Inbox, Info, TriangleAlert, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { detectMapping, isEmptyRow, mapRows, type ColumnMapping } from '@shared/import/mapping';
import type { ApplicationCreateInput, BulkCreateResult } from '@shared/schema';
import { StatusSelect } from '@/components/applications/status-badge';
import { ExportView } from '@/components/export/export-view';
import { MappingEditor, mappingProblems } from '@/components/import/mapping-editor';
import { PreviewTable } from '@/components/import/preview-table';
import { SourcePicker } from '@/components/import/source-picker';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/misc';
import { PageTabs, type PageTab } from '@/components/ui/page-tabs';
import { errorMessage } from '@/lib/api';
import { pluralize } from '@/lib/format';
import { useApplications, useBulkCreate, usePipeline } from '@/lib/queries';
import { loadFile, parsePastedText, readWorkbook, type LoadedSource } from '@/lib/spreadsheet';
import { t, tx } from '@/lib/i18n';

type View = 'import' | 'export';

const TABS: readonly PageTab<View>[] = [
  { value: 'import', label: t('Importer'), detail: t('Un tableau de suivi, ou la réponse de votre IA'), icon: Upload },
  { value: 'export', label: t('Exporter'), detail: t('Relevé France Travail, Excel, CSV, JSON'), icon: Download },
];

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-xl bg-subtle/60 px-4 py-3">
      <p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

interface ImportResult extends BulkCreateResult {
  toSort: number;
}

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

export function ImportPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('vue') === 'export' ? 'export' : 'import';
  const { data: apps = [] } = useApplications();
  const pipeline = usePipeline();
  const bulkCreate = useBulkCreate();
  const [source, setSource] = useState<LoadedSource | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [chosenStatus, setChosenStatus] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const defaultStatus = chosenStatus ?? pipeline.inbox.id;

  const accept = (loaded: LoadedSource) => {
    if (loaded.table.rows.length === 0) {
      toast.error(t('Aucune ligne de données trouvée (la première ligne doit contenir les en-têtes).'));
      return;
    }
    setSource(loaded);
    setMapping(detectMapping(loaded.table.columns));
  };

  const onFile = async (file: File) => {
    setBusy(true);
    try {
      accept(await loadFile(file));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const onPaste = (text: string) => {
    try {
      accept({ name: t('Texte collé'), buffer: null, table: parsePastedText(text) });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const onSheet = async (sheet: string) => {
    if (!source?.buffer) return;
    try {
      const table = await readWorkbook(source.buffer, sheet);
      setSource({ ...source, table });
      setMapping(detectMapping(table.columns));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const rows = useMemo(() => {
    if (!source) return [];
    const nonEmpty = source.table.rows.filter((r) => !isEmptyRow(r, mapping));
    return mapRows(nonEmpty, mapping, { pipeline, defaultStatus, existing: apps });
  }, [source, mapping, pipeline, defaultStatus, apps]);

  const problems = mappingProblems(mapping);
  const companyMapped = Object.values(mapping).includes('company');
  const valid = rows.filter((r) => r.data !== null);
  const toImport = valid.filter((r) => !(skipDuplicates && r.duplicate));
  const counts = {
    ready: toImport.length,
    duplicates: valid.filter((r) => r.duplicate).length,
    warnings: valid.filter((r) => r.warnings.length > 0).length,
    errors: rows.length - valid.length,
  };

  const restart = () => {
    setSource(null);
    setResult(null);
    setMapping({});
  };

  const runImport = () => {
    const applications = toImport.map((r) => r.data as ApplicationCreateInput);
    bulkCreate.mutate(
      { applications, skipDuplicates },
      {
        onSuccess: (res) => {
          // La liste des candidatures n'est pas encore rechargée.
          const inbox = applications.filter((a) => a.status === pipeline.inbox.id).length;
          setResult({ ...res, toSort: Math.min(inbox, res.created) });
          toast.success(`${pluralize(res.created, 'candidature importée', 'candidatures importées')}`);
        },
      },
    );
  };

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
          <SourcePicker onFile={onFile} onPaste={onPaste} busy={busy} />
        ) : (
          <div className="space-y-5">
            {source.table.isBackup && (
              <div className="flex gap-3 rounded-xl bg-sky-500/10 p-4 text-sm text-sky-800 ring-1 ring-sky-500/20 dark:text-sky-200">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  {tx('Ce fichier est une {0}. Pour tout restaurer avec l’historique, passez par {1}. Ici, seules les candidatures seront ajoutées.', <strong>{t('sauvegarde complète')}</strong>, <Link to="/parametres#sauvegardes" className="font-medium underline">{t('Paramètres → Restaurer')}</Link>)}
                </p>
              </div>
            )}

            <Card>
              <CardHeader
                icon={<FileSpreadsheet />}
                title={source.name}
                description={`${pluralize(source.table.rows.length, 'ligne')} · ${pluralize(source.table.columns.length, 'colonne')}`}
                action={
                  source.table.sheetNames.length > 1 && (
                    <Select value={source.table.sheetName ?? ''} onChange={(e) => onSheet(e.target.value)} className="h-8 w-auto text-xs" aria-label={t('Feuille')}>
                      {source.table.sheetNames.map((n) => <option key={n} value={n}>{t('Feuille : {0}', n)}</option>)}
                    </Select>
                  )
                }
              />
              <CardBody className="space-y-4">
                <p className="text-sm text-muted">{t('Vérifiez la correspondance entre vos colonnes et les champs de l’application.')}</p>
                <MappingEditor columns={source.table.columns} rows={source.table.rows} mapping={mapping} onChange={setMapping} />
                {problems.map((p) => (
                  <p key={p} className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
                    <TriangleAlert className="size-4 shrink-0" /> {p}
                  </p>
                ))}
              </CardBody>
            </Card>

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
                  <Button variant="primary" onClick={runImport} disabled={counts.ready === 0 || !companyMapped || bulkCreate.isPending}>
                    {t('Importer {0}', counts.ready > 0 ? counts.ready : '')}
                  </Button>
                </div>
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

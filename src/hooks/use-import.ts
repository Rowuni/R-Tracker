import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { detectMapping, isEmptyRow, mapRows, type ColumnMapping } from '@shared/import/mapping';
import type { ApplicationCreateInput, BulkCreateResult } from '@shared/schema';
import { errorMessage } from '@/lib/api';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useBulkCreate, usePipeline } from '@/lib/queries';
import { loadFile, parsePastedText, readWorkbook, type LoadedSource } from '@/lib/spreadsheet';

export interface ImportResult extends BulkCreateResult {
  toSort: number;
}

/** Les étapes d'un import : lire un fichier, relier ses colonnes, choisir les lignes, envoyer. */
export function useImport() {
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

  return {
    source, mapping, setMapping, defaultStatus, setChosenStatus, skipDuplicates, setSkipDuplicates, busy, result, rows, counts,
    onFile, onPaste, onSheet, restart, runImport,
    canImport: counts.ready > 0 && Object.values(mapping).includes('company') && !bulkCreate.isPending,
  };
}

export type ImportState = ReturnType<typeof useImport>;

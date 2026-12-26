import { FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import type { Application } from '@shared/schema';
import { downloadBlob, downloadJson, timestampForFile } from '@/lib/download';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { usePipeline } from '@/lib/queries';
import { ExportOption } from './export-option';

/** 500 Ko : chargée seulement à l'export. */
const loadSpreadsheet = () => import('@/lib/spreadsheet');

interface FileOptionsProps {
  applications: readonly Application[];
  onDone?: () => void;
}

/** Les formats que l'import sait relire. */
export function FileOptions({ applications, onDone }: FileOptionsProps) {
  const pipeline = usePipeline();
  const fileName = (extension: string) => `candidatures_${timestampForFile()}.${extension}`;
  const done = (format: string) => {
    toast.success(t('{0} exportée(s) en {1}', pluralize(applications.length, 'candidature'), format));
    onDone?.();
  };
  const run = (task: () => Promise<void>) => {
    task().catch(() => toast.error(t('L’export a échoué. Rechargez la page et réessayez.')));
  };

  return (
    <>
      <ExportOption
        icon={<FileSpreadsheet />}
        tone="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
        title={t('Excel (.xlsx)')}
        description={t('Pour Excel, LibreOffice ou Google Sheets')}
        onClick={() => run(async () => {
          const { buildWorkbook, workbookToBlob } = await loadSpreadsheet();
          downloadBlob(workbookToBlob(buildWorkbook(applications, pipeline)), fileName('xlsx'));
          done(t('Excel'));
        })}
      />
      <ExportOption
        icon={<FileText />}
        tone="bg-sky-500/12 text-sky-700 dark:text-sky-300"
        title="CSV (.csv)"
        description={t('Séparateur point-virgule, compatible Excel français')}
        onClick={() => run(async () => {
          const { applicationsToCsv } = await loadSpreadsheet();
          downloadBlob(new Blob([applicationsToCsv(applications, pipeline)], { type: 'text/csv;charset=utf-8' }), fileName('csv'));
          done('CSV');
        })}
      />
      <ExportOption
        icon={<FileJson />}
        tone="bg-amber-500/12 text-amber-700 dark:text-amber-300"
        title="JSON (.json)"
        description={t('Format brut, idéal pour scripts et réimport')}
        onClick={() => {
          downloadJson(applications, fileName('json'));
          done('JSON');
        }}
      />
    </>
  );
}

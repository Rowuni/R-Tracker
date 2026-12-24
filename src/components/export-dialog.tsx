import { ClipboardList, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Application } from '@shared/schema';
import { downloadBlob, downloadJson, timestampForFile } from '@/lib/download';
import { pluralize } from '@/lib/format';
import { usePipeline } from '@/lib/queries';
import { SearchReportForm } from './search-report-form';
import { Modal } from './ui/dialog';
import { t } from '@/lib/i18n';

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applications: readonly Application[];
  scope?: string;
}

/** 500 Ko : chargée seulement à l'export. */
const loadSpreadsheet = () => import('@/lib/spreadsheet');

interface OptionProps {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}

function Option({ icon, title, description, onClick }: OptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 ring-line transition hover:bg-subtle hover:ring-accent/40"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent [&_svg]:size-5">{icon}</span>
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </button>
  );
}

export function ExportDialog({ open, onOpenChange, applications, scope }: ExportDialogProps) {
  const pipeline = usePipeline();
  const [reporting, setReporting] = useState(false);
  const change = (next: boolean) => {
    if (!next) setReporting(false);
    onOpenChange(next);
  };
  const base = `candidatures_${timestampForFile()}`;
  const done = (format: string) => {
    toast.success(t('{0} exportée(s) en {1}', pluralize(applications.length, 'candidature'), format));
    change(false);
  };
  const run = (task: () => Promise<void>) => {
    task().catch(() => toast.error(t('L’export a échoué. Rechargez la page et réessayez.')));
  };

  const selection = `${scope ? `${scope} : ` : ''}${pluralize(applications.length, 'candidature')}`;

  if (reporting) {
    return (
      <Modal open={open} onOpenChange={change} title={t('Relevé pour France Travail')} description={`${selection}.`}>
        <SearchReportForm applications={applications} onBack={() => setReporting(false)} onDone={() => change(false)} />
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={change}
      title={t('Exporter')}
      description={t('{0}. Les fichiers Excel, CSV et JSON peuvent être réimportés tels quels.', selection)}
    >
      <div className="space-y-2">
        <Option
          icon={<FileSpreadsheet />}
          title={t('Excel (.xlsx)')}
          description={t('Pour Excel, LibreOffice ou Google Sheets')}
          onClick={() => run(async () => {
            const { buildWorkbook, workbookToBlob } = await loadSpreadsheet();
            downloadBlob(workbookToBlob(buildWorkbook(applications, pipeline)), `${base}.xlsx`);
            done(t('Excel'));
          })}
        />
        <Option
          icon={<FileText />}
          title="CSV (.csv)"
          description={t('Séparateur point-virgule, compatible Excel français')}
          onClick={() => run(async () => {
            const { applicationsToCsv } = await loadSpreadsheet();
            downloadBlob(new Blob([applicationsToCsv(applications, pipeline)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
            done('CSV');
          })}
        />
        <Option
          icon={<FileJson />}
          title="JSON (.json)"
          description={t('Format brut, idéal pour scripts et réimport')}
          onClick={() => {
            downloadJson(applications, `${base}.json`);
            done('JSON');
          }}
        />
        <Option
          icon={<ClipboardList />}
          title={t('Relevé pour France Travail (.pdf)')}
          description={t('Vos démarches datées, pour justifier votre recherche d’emploi')}
          onClick={() => setReporting(true)}
        />
      </div>
    </Modal>
  );
}

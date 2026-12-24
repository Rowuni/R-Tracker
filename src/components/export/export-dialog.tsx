import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import type { Application } from '@shared/schema';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Modal } from '../ui/dialog';
import { ExportOption } from './export-option';
import { FileOptions } from './file-options';
import { SearchReportForm } from './search-report-form';

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applications: readonly Application[];
  scope?: string;
}

/** Pour une liste filtrée ou une sélection. La page Importer / Exporter prend toute la recherche. */
export function ExportDialog({ open, onOpenChange, applications, scope }: ExportDialogProps) {
  const [reporting, setReporting] = useState(false);
  const change = (next: boolean) => {
    if (!next) setReporting(false);
    onOpenChange(next);
  };
  const close = () => change(false);

  const selection = `${scope ? `${scope} : ` : ''}${pluralize(applications.length, 'candidature')}`;

  if (reporting) {
    return (
      <Modal open={open} onOpenChange={change} title={t('Relevé pour France Travail')} description={`${selection}.`}>
        <SearchReportForm applications={applications} onBack={() => setReporting(false)} onDone={close} />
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
        <FileOptions applications={applications} onDone={close} />
        <ExportOption
          icon={<ClipboardList />}
          title={t('Relevé pour France Travail (.pdf)')}
          description={t('Vos démarches datées, pour justifier votre recherche d’emploi')}
          onClick={() => setReporting(true)}
        />
      </div>
    </Modal>
  );
}

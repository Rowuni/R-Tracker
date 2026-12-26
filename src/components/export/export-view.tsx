import { Archive, ClipboardList, Download, Files } from 'lucide-react';
import { Link } from 'react-router';
import { downloadBackup } from '@/lib/backup-file';
import { pluralize } from '@/lib/format';
import { t, tx } from '@/lib/i18n';
import { useApplications } from '@/lib/queries';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { EmptyState, PageLoader } from '../ui/misc';
import { FileOptions } from './file-options';
import { SearchReportForm } from './search-report-form';

/** Toutes les recherches, et pas seulement celle qui est ouverte. */
function BackupCard() {
  const settings = <Link to="/parametres#sauvegardes" className="font-medium underline">{t('Paramètres → Dossier et copie complète')}</Link>;
  return (
    <Card>
      <CardHeader
        icon={<Archive />}
        title={t('Sauvegarde complète')}
        description={tx('Toutes vos recherches et leur historique. Pour restaurer : {0}.', settings)}
        action={<Button size="sm" onClick={() => void downloadBackup()}><Download /> {t('Télécharger')}</Button>}
        className="pb-4"
      />
    </Card>
  );
}

export function ExportView() {
  const { data: applications } = useApplications();
  if (!applications) return <PageLoader />;

  if (applications.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <EmptyState icon={<Download />} title={t('Aucune candidature à exporter')} />
        </Card>
        <BackupCard />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card>
        <CardHeader
          icon={<ClipboardList />}
          title={t('Relevé pour France Travail')}
          description={t('Un PDF de vos démarches datées, à montrer à votre conseiller.')}
        />
        <CardBody>
          <SearchReportForm applications={applications} />
        </CardBody>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader icon={<Files />} title={t('Vos candidatures')} description={t('{0}. Ces fichiers peuvent être réimportés tels quels.', pluralize(applications.length, 'candidature'))} />
          <CardBody className="space-y-2">
            <FileOptions applications={applications} />
          </CardBody>
        </Card>
        <BackupCard />
      </div>
    </div>
  );
}

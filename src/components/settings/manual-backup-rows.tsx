import { Download, RotateCcw } from 'lucide-react';
import { useRef } from 'react';
import { toast } from 'sonner';
import { backupSchema } from '@shared/schema';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { downloadBackup } from '@/lib/backup-file';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useRestoreBackup, useSystem } from '@/lib/queries';
import { decodeText } from '@/lib/text-decode';
import { SettingRow } from './setting-row';

/** Copies à la demande, sous les sauvegardes automatiques. */
export function ManualBackupRows() {
  const { data: apps = [] } = useApplications();
  const { data: system } = useSystem();
  const restore = useRestoreBackup();
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);

  const onRestoreFile = async (file: File) => {
    try {
      const parsed = backupSchema.safeParse(JSON.parse(decodeText(await file.arrayBuffer())));
      if (!parsed.success) {
        toast.error(t('Ce fichier n’est pas une sauvegarde R-Tracker valide. Pour ajouter des candidatures, utilisez la page Importer / Exporter.'));
        return;
      }
      const ok = await confirm({
        title: t('Restaurer cette sauvegarde ?'),
        description: t('Toutes les données actuelles ({0}) seront remplacées par les {1} de la sauvegarde.', pluralize(apps.length, 'candidature'), pluralize(parsed.data.applications.length, 'candidature')),
        confirmLabel: t('Remplacer mes données'),
        danger: true,
      });
      if (!ok) return;
      restore.mutate(parsed.data, {
        onSuccess: (res) => toast.success(t('Restauration terminée : {0}, {1}', pluralize(res.applications, 'candidature'), pluralize(res.events, 'événement'))),
      });
    } catch {
      toast.error(t('Fichier JSON illisible'));
    }
  };

  return (
    <>
      <SettingRow label={t('Sauvegarde complète (JSON)')}>
        <span className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void downloadBackup()}><Download /> {t('Télécharger')}</Button>
          <Button size="sm" onClick={() => fileInput.current?.click()} disabled={restore.isPending}><RotateCcw /> {t('Restaurer un fichier')}</Button>
          <input ref={fileInput} type="file" accept=".json,application/json" className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onRestoreFile(file);
              e.target.value = '';
            }} />
        </span>
      </SettingRow>
      {system && system.dataFile !== ':memory:' && (
        <p className="text-xs text-muted">
          {t('Fichier des données :')} <span className="font-mono text-fg break-all">{system.dataFile}</span>
        </p>
      )}
    </>
  );
}

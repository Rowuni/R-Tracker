import { toast } from 'sonner';
import { api, errorMessage } from './api';
import { downloadJson, timestampForFile } from './download';
import { t } from './i18n';

/** Toutes les données, historique compris. Se restaure depuis les Paramètres. */
export async function downloadBackup(): Promise<void> {
  try {
    downloadJson(await api.getBackup(), `sauvegarde_r-tracker_${timestampForFile()}.json`);
    toast.success(t('Sauvegarde téléchargée'));
  } catch (error) {
    toast.error(errorMessage(error));
  }
}

import { toast } from 'sonner';
import { t } from '@/lib/i18n';

/** Copie un texte et confirme ; renvoie false si le navigateur refuse. */
export async function copyText(text: string, confirmation = t('Copié')): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(confirmation);
    return true;
  } catch {
    toast.error(t('Copie refusée par le navigateur : sélectionnez le texte et copiez-le à la main.'));
    return false;
  }
}

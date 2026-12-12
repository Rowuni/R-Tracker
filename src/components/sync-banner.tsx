import { Laptop, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SyncOffer } from '@shared/system';
import { formatDateTime, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useDismissSyncOffer, useRestoreAutoBackup, useSyncOffer } from '@/lib/queries';
import { Button } from './ui/button';
import { useConfirm } from './ui/confirm';

const sameCopy = (a: SyncOffer, b: SyncOffer) => a.name === b.name && a.savedAt === b.savedAt;

/**
 * Bandeau visible sur toutes les pages quand un autre ordinateur a laissé des données plus récentes dans le
 * dossier de sauvegarde partagé. Les reprendre fait d'abord une copie de sécurité des données d'ici.
 */
export function SyncBanner() {
  const { data: offer, refetch } = useSyncOffer();
  const restore = useRestoreAutoBackup();
  const dismiss = useDismissSyncOffer();
  const confirm = useConfirm();
  if (!offer) return null;

  const savedAt = formatDateTime(offer.savedAt);
  const take = async () => {
    // L'offre affichée peut dater de quelques minutes : les données d'ici ou la copie ont pu changer depuis.
    const { data: fresh } = await refetch();
    if (!fresh || !sameCopy(fresh, offer)) {
      toast.info(t('Les données proposées viennent de changer : vérifiez le bandeau.'));
      return;
    }
    if (fresh.conflict) {
      const ok = await confirm({
        title: t('Remplacer les données de cet ordinateur ?'),
        description: t(
          'Vos candidatures ont aussi changé ici. Elles seront remplacées par celles de {0} ({1}). Une copie de l’état actuel est faite juste avant, pour pouvoir revenir en arrière depuis Paramètres.',
          fresh.device,
          pluralize(fresh.applications, 'candidature'),
        ),
        confirmLabel: t('Remplacer'),
        danger: true,
      });
      if (!ok) return;
    }
    restore.mutate(fresh.name, { onSuccess: () => toast.success(t('Données de {0} reprises', fresh.device)) });
  };
  const busy = restore.isPending || dismiss.isPending;

  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-accent/25 bg-accent/8 px-4 py-2 text-sm text-fg">
      <Laptop className="size-4 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-[1_1_16rem]">
        <span className="font-medium">{t('Données plus récentes sur {0}.', offer.device)}</span>{' '}
        <span className="text-muted">
          {offer.conflict
            ? t('Enregistrées le {0}, mais vos candidatures ont aussi changé ici.', savedAt)
            : t('Enregistrées le {0} ({1}).', savedAt, pluralize(offer.applications, 'candidature'))}
        </span>
      </p>
      <Button size="sm" variant="ghost" onClick={() => dismiss.mutate(offer)} disabled={busy}>
        {t('Garder celles d’ici')}
      </Button>
      <Button size="sm" variant="primary" onClick={() => void take()} disabled={busy}>
        {restore.isPending && <Loader2 className="animate-spin" />}
        {t('Reprendre ces données')}
      </Button>
    </div>
  );
}

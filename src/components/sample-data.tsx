import { FlaskConical, Loader2, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useClearSample, useLoadSample, useSampleData, useSearches } from '@/lib/queries';
import { Button } from './ui/button';
import { useConfirm } from './ui/confirm';
import { t, tx } from '@/lib/i18n';

/**
 * Bouton du premier lancement : remplit l'application de candidatures fictives pour l'explorer.
 * Absent dans une nouvelle recherche vide quand d'autres recherches ont déjà des candidatures.
 */
export function TrySampleButton() {
  const load = useLoadSample();
  const { data: searches } = useSearches();
  const onClick = () =>
    load.mutate(undefined, {
      onSuccess: ({ applications }) => toast.success(t('{0} candidatures d’exemple chargées', applications), { description: t('Explorez librement : tout s’efface en un clic.') }),
    });
  if (searches && (searches.searches.length > 1 || searches.searches.some((s) => s.applications > 0))) return null;
  return (
    <Button onClick={onClick} disabled={load.isPending}>
      {tx('{0} Essayer avec des données d’exemple', load.isPending ? <Loader2 className="animate-spin" /> : <FlaskConical />)}
    </Button>
  );
}

/** Bandeau visible sur toutes les pages tant que les données d'exemple sont chargées. */
export function SampleDataBanner() {
  const active = useSampleData();
  const clear = useClearSample();
  const confirm = useConfirm();
  const navigate = useNavigate();
  if (!active) return null;

  const onClear = async () => {
    const ok = await confirm({
      title: t('Effacer les données d’exemple ?'),
      description: t('Toutes les candidatures, y compris celles que vous avez ajoutées entre-temps, seront supprimées. Colonnes, profil et réglages reviennent à leur état d’origine.'),
      confirmLabel: t('Tout effacer et commencer'),
      danger: true,
    });
    if (!ok) return;
    clear.mutate(undefined, {
      onSuccess: () => {
        toast.success(t('Application remise à zéro'), { description: t('À vous de jouer !') });
        void navigate('/');
      },
    });
  };

  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-900 dark:text-amber-100">
      <FlaskConical className="size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
      <p className="min-w-0 flex-[1_1_16rem]">
        <span className="font-medium">{t('Données d’exemple.')}</span>{' '}
        <span className="text-amber-900/80 dark:text-amber-100/80">{t('Les entreprises sont fictives : testez tout, rien n’est envoyé nulle part.')}</span>
      </p>
      <Button size="sm" variant="outline" onClick={() => void onClear()} disabled={clear.isPending} className="text-amber-950 ring-amber-500/40 hover:bg-amber-500/15 dark:text-amber-50">
        {tx('{0} Tout effacer et commencer', clear.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />)}
      </Button>
    </div>
  );
}

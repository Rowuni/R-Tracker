import { t } from '@/lib/i18n';
import { Button } from '../ui/button';

interface KeepOrDeleteProps {
  companies: readonly string[];
  pending: boolean;
  onKeep: () => void;
  onDelete: () => void;
}

/** Jamais de suppression sans demander : l'offre saisie pour essayer peut être une vraie. */
export function KeepOrDelete({ companies, pending, onKeep, onDelete }: KeepOrDeleteProps) {
  const several = companies.length > 1;
  return (
    <>
      <h2 id="tour-title" className="font-display text-lg font-semibold tracking-tight text-fg">{several ? t('Garder ces candidatures ?') : t('Garder cette candidature ?')}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {several
          ? t('Vous avez créé {0} pendant la visite. Supprimez-les si c’étaient des essais, gardez-les si ces offres vous intéressent vraiment.', companies.map((c) => `« ${c} »`).join(', '))
          : t('Vous avez créé « {0} » pendant la visite. Supprimez-la si c’était un essai, gardez-la si cette offre vous intéresse vraiment.', companies[0])}
      </p>
      <div className="mt-5 flex items-center justify-between gap-2">
        <Button variant="ghost" className="hover:text-rose-600" onClick={onDelete} disabled={pending}>{several ? t('Les supprimer') : t('La supprimer')}</Button>
        <Button variant="primary" onClick={onKeep} disabled={pending}>{several ? t('Les garder') : t('La garder')}</Button>
      </div>
    </>
  );
}

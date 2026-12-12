import { ArrowUpRight, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/misc';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useCheckUpdates, useSystem, useUpdateUpdates, useUpdates } from '@/lib/queries';

/** Nouvelle version disponible, vérification automatique et vérification à la demande. */
export function UpdatesCard() {
  const { data: system } = useSystem();
  const { data: updates } = useUpdates();
  const configure = useUpdateUpdates();
  const check = useCheckUpdates();

  const checkNow = () =>
    check.mutate(undefined, {
      onSuccess: (status) => {
        if (status.failed) toast.error(t('Impossible de vérifier pour le moment : êtes-vous connecté à Internet ?'));
        else if (!status.available) toast.success(t('Vous avez la dernière version.'));
      },
    });

  return (
    <Card>
      <CardHeader icon={<RefreshCw />} title={t('Mises à jour')} description={t('Une nouvelle version garde vos données telles quelles.')} />
      <CardBody className="space-y-4">
        {updates?.available && updates.latest && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-accent/8 px-3 py-2.5 ring-1 ring-accent/25">
            <Sparkles className="size-4 text-accent" />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium text-fg">{t('La version {0} est disponible', updates.latest.version)}</span>
              <span className="block text-xs text-muted">
                {system?.packaged
                  ? t('Téléchargez-la et remplacez le programme : vos données sont conservées.')
                  : t('Depuis le code source : git pull, puis npm install.')}
              </span>
            </span>
            <a href={updates.latest.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary', 'sm')}>
              {t('Voir la nouvelle version')} <ArrowUpRight />
            </a>
          </div>
        )}
        {updates && (
          <>
            <Switch
              checked={updates.enabled}
              onChange={(enabled) => configure.mutate({ enabled })}
              disabled={configure.isPending}
              label={t('Vérifier les mises à jour automatiquement')}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={checkNow} disabled={check.isPending}>
                <RefreshCw className={check.isPending ? 'animate-spin' : undefined} /> {t('Vérifier maintenant')}
              </Button>
              {updates.checkedAt && (
                <span className="text-xs text-muted">{t('Dernière vérification : {0}', formatDateTime(updates.checkedAt))}</span>
              )}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

import { ArrowUpRight, Download, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useCheckUpdates, useInstallUpdate, useSystem, useUpdateUpdates, useUpdates } from '@/lib/queries';
import { UPDATED_KEY, waitForVersion } from '@/lib/restart';

/** Nouvelle version disponible (installée d'un clic avec l'exécutable), vérification automatique et à la demande. */
export function UpdatesCard() {
  const { data: system } = useSystem();
  const { data: updates } = useUpdates();
  const configure = useUpdateUpdates();
  const check = useCheckUpdates();
  const install = useInstallUpdate();
  /** Version installée dont on attend le redémarrage ; `stalled` : elle n'a pas répondu à temps. */
  const [restart, setRestart] = useState<{ version: string; stalled: boolean } | null>(null);

  // La page vient d'être rechargée sur la nouvelle version.
  useEffect(() => {
    const updated = sessionStorage.getItem(UPDATED_KEY);
    if (updated === null) return;
    sessionStorage.removeItem(UPDATED_KEY);
    toast.success(t('R-Tracker {0} est installé.', updated));
  }, []);

  const checkNow = () =>
    check.mutate(undefined, {
      onSuccess: (status) => {
        if (status.failed) toast.error(t('Impossible de vérifier pour le moment : êtes-vous connecté à Internet ?'));
        else if (!status.available) toast.success(t('Vous avez la dernière version.'));
      },
    });

  const installNow = () =>
    install.mutate(undefined, {
      onSuccess: async ({ version }) => {
        setRestart({ version, stalled: false });
        const back = await waitForVersion(version, { read: async () => (await api.getSystem()).version });
        if (back) {
          sessionStorage.setItem(UPDATED_KEY, version);
          window.location.reload();
        } else {
          setRestart({ version, stalled: true });
        }
      },
    });

  const latest = updates?.available ? updates.latest : null;
  const busy = install.isPending || (restart !== null && !restart.stalled);

  function hint(version: string): string {
    if (restart?.stalled) return t('R-Tracker ne s’est pas relancé : ouvrez-le à nouveau. La version {0} est déjà installée.', version);
    if (restart) return t('Installée : R-Tracker redémarre, la page se rechargera d’elle-même.');
    if (install.isPending) return t('Téléchargement et vérification de la nouvelle version…');
    if (updates?.installable) return t('Installez-la d’un clic : R-Tracker redémarre et vos données sont conservées.');
    if (system?.packaged) return t('Téléchargez-la et remplacez le programme : vos données sont conservées.');
    return t('Depuis le code source : git pull, puis npm install.');
  }

  return (
    <Card>
      <CardHeader icon={<RefreshCw />} title={t('Mises à jour')} description={t('Une nouvelle version garde vos données telles quelles.')} />
      <CardBody className="space-y-4">
        {latest && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-accent/8 px-3 py-2.5 ring-1 ring-accent/25">
            <Sparkles className="size-4 text-accent" />
            <span className="min-w-48 flex-1 basis-56 text-sm">
              <span className="block font-medium text-fg">{t('La version {0} est disponible', latest.version)}</span>
              <span className="block text-xs text-muted">{hint(latest.version)}</span>
            </span>
            {updates?.installable ? (
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <a href={latest.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('ghost', 'sm')}>
                  {t('Voir les nouveautés')} <ArrowUpRight />
                </a>
                <Button variant="primary" size="sm" onClick={installNow} disabled={busy || restart !== null}>
                  {busy ? <Loader2 className="animate-spin" /> : <Download />}
                  {install.isPending ? t('Installation…') : restart ? t('Redémarrage…') : t('Installer la version {0}', latest.version)}
                </Button>
              </div>
            ) : (
              <a href={latest.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary', 'sm')}>
                {t('Voir la nouvelle version')} <ArrowUpRight />
              </a>
            )}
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
              <Button size="sm" onClick={checkNow} disabled={check.isPending || busy}>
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

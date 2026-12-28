import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Input } from '@/components/ui/field';
import { useRestart } from '@/hooks/use-restart';
import { t } from '@/lib/i18n';
import { useExperimental, useFindExperimental, useInstallExperimental, useLeaveExperimental } from '@/lib/queries';
import { FoldPanel } from './panel';
import { SettingRow } from './setting-row';

/** Pour les testeurs : un code donne une version d'essai. Absent là où l'application ne s'installe pas elle-même. */
export function ExperimentalCard() {
  const { data: status } = useExperimental();
  const find = useFindExperimental();
  const install = useInstallExperimental();
  const leave = useLeaveExperimental();
  const { restart, follow } = useRestart();
  const confirm = useConfirm();
  const [code, setCode] = useState('');
  if (!status?.available) return null;

  const busy = find.isPending || install.isPending || leave.isPending || (restart !== null && !restart.stalled);

  const search = (typed?: string) => find.mutate(typed, {
    onSuccess: async ({ version }) => {
      const accepted = await confirm({
        title: t('Installer la version expérimentale {0} ?', version),
        description: t('Elle peut mal fonctionner. Vos données sont copiées avant, et R-Tracker redémarre.'),
        confirmLabel: t('Installer'),
      });
      if (accepted) install.mutate(typed, { onSuccess: follow });
    },
  });

  const goBack = async () => {
    const accepted = await confirm({
      title: t('Revenir à la version normale ?'),
      description: t('Vos données sont copiées avant, et R-Tracker redémarre.'),
      confirmLabel: t('Revenir'),
    });
    if (accepted) leave.mutate(undefined, { onSuccess: follow });
  };

  const progress = restart?.stalled
    ? t('R-Tracker ne s’est pas relancé : ouvrez-le à nouveau. La version {0} est déjà installée.', restart.version)
    : restart ? t('Installée : R-Tracker redémarre, la page se rechargera d’elle-même.')
      : install.isPending || leave.isPending ? t('Téléchargement et vérification de la nouvelle version…') : null;

  return (
    <FoldPanel id="versions-experimentales" title={t('Versions expérimentales')}>
      <div className="space-y-4">
        {status.active && (
          <SettingRow label={t('Vous utilisez la version expérimentale {0}', status.current)}>
            <div className="flex flex-wrap gap-2">
              {status.remembered && <Button size="sm" disabled={busy} onClick={() => search()}>{t('Chercher la suivante')}</Button>}
              <Button size="sm" disabled={busy} onClick={() => void goBack()}>{t('Revenir à la version normale')}</Button>
            </div>
          </SettingRow>
        )}
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); search(code.trim()); }}>
          <SettingRow label={t('Code de test')} htmlFor="experimental-code" hint={t('Donné par Rowuni aux personnes qui essaient une nouveauté.')}>
            <div className="flex min-w-0 gap-2">
              <Input id="experimental-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={100} autoComplete="off" spellCheck={false} className="w-44 min-w-0" />
              <Button type="submit" disabled={busy || code.trim() === ''}>{find.isPending && <Loader2 className="animate-spin" />}{t('Chercher')}</Button>
            </div>
          </SettingRow>
        </form>
        {progress && <p role="status" className="text-xs text-muted">{progress}</p>}
      </div>
    </FoldPanel>
  );
}

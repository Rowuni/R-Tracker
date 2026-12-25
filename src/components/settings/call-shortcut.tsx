import { Switch } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { useSetCallShortcut, useSystem } from '@/lib/queries';

/** Application de bureau seulement : dans un navigateur, le raccourci ne marche que sur la page. */
export function CallShortcutSwitch() {
  const { data: system } = useSystem();
  const setShortcut = useSetCallShortcut();
  if (!system?.callShortcut.available) return null;
  const { enabled, busy } = system.callShortcut;
  return (
    <div className="mt-4 border-t border-line pt-4">
      <Switch
        checked={enabled} onChange={(value) => setShortcut.mutate(value)} disabled={setShortcut.isPending}
        label={t('« On m’appelle » depuis n’importe quel logiciel')}
        description={t('Ctrl Alt R ouvre R-Tracker sur la recherche de candidature, même fenêtre fermée.')}
      />
      {busy && <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">{t('Un autre logiciel utilise déjà Ctrl Alt R. Passez par l’icône de R-Tracker, près de l’horloge.')}</p>}
    </div>
  );
}

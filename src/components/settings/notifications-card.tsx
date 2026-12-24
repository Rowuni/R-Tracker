import { BellRing, Power } from 'lucide-react';
import { toast } from 'sonner';
import type { SystemStatus } from '@shared/system';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Spinner, Switch } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';
import { HOURS, formatHour } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSetAutostart, useSetKeepRunning, useSystem, useUpdateNotifications } from '@/lib/queries';
import { InlineSelect, Panel } from './panel';
import { SettingRow } from './setting-row';

async function testNotification(): Promise<void> {
  try {
    const { sent } = await api.testNotification();
    if (sent) toast.success(t('Notification envoyée : elle doit apparaître dans un coin de l’écran.'));
    else toast.error(t('La notification n’a pas pu s’afficher. Vérifiez qu’elles sont autorisées dans les réglages du système.'));
  } catch (error) {
    toast.error(errorMessage(error));
  }
}

function QuitButton() {
  const confirm = useConfirm();
  const quit = async () => {
    const ok = await confirm({
      title: t('Arrêter R-Tracker ?'),
      description: t('Les notifications et les sauvegardes automatiques s’arrêtent jusqu’au prochain lancement, et cette page ne répondra plus.'),
      confirmLabel: t('Arrêter'),
    });
    if (!ok) return;
    try {
      await api.quit();
      toast.success(t('R-Tracker est arrêté. Vous pouvez fermer cet onglet.'), { duration: Infinity });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return <Button size="sm" onClick={() => void quit()}><Power /> {t('Arrêter R-Tracker')}</Button>;
}

/** Seulement ce que le système permet : rien, par exemple, lancé depuis le code source. */
function StartupRows({ system }: { system: SystemStatus }) {
  const autostart = useSetAutostart();
  const keepRunning = useSetKeepRunning();
  return (
    <>
      {system.autostart.available && (
        <Switch
          checked={system.autostart.enabled} onChange={(enabled) => autostart.mutate(enabled)} disabled={autostart.isPending}
          label={t('Lancer R-Tracker à l’ouverture de session')}
        />
      )}
      {system.keepRunning.available && (
        <Switch
          checked={system.keepRunning.enabled} onChange={(enabled) => keepRunning.mutate(enabled)} disabled={keepRunning.isPending}
          label={t('Garder R-Tracker ouvert quand sa fenêtre est fermée')}
        />
      )}
    </>
  );
}

export function NotificationsCard() {
  const { data: system } = useSystem();
  const update = useUpdateNotifications();
  if (!system) return <Panel id="notifications" title={t('Notifications')}><Spinner /></Panel>;

  const { notifications } = system;
  const off = !notifications.enabled;
  const hour = (update.isPending ? update.variables.hour : undefined) ?? notifications.hour;
  return (
    <Panel
      id="notifications" title={t('Notifications')}
      action={notifications.supported && (
        <Switch
          checked={notifications.enabled} onChange={(enabled) => update.mutate({ enabled })} disabled={update.isPending}
          label={<span className="sr-only">{t('Activer les notifications')}</span>}
        />
      )}
    >
      <div className="-mt-2 divide-y divide-line [&>*]:py-3">
        {notifications.supported ? (
          <>
            <SettingRow label={t('Me rappeler chaque jour mes entretiens et mes actions à faire, à')} htmlFor="notify-hour">
              <InlineSelect id="notify-hour" value={hour} disabled={off} onChange={(e) => update.mutate({ hour: Number(e.target.value) })}>
                {HOURS.map((h) => <option key={h} value={h}>{formatHour(h)}</option>)}
              </InlineSelect>
            </SettingRow>
            <Switch
              checked={notifications.beforeInterview} onChange={(beforeInterview) => update.mutate({ beforeInterview })} disabled={off || update.isPending}
              label={t('Me prévenir une heure avant chaque entretien')}
            />
          </>
        ) : (
          <p className="text-sm text-muted">{t('Les notifications ne sont pas disponibles sur ce système.')}</p>
        )}
        <StartupRows system={system} />
      </div>
      {(notifications.supported || system.canQuit) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {notifications.supported && <Button size="sm" disabled={off} onClick={() => void testNotification()}><BellRing /> {t('Essayer une notification')}</Button>}
          {system.canQuit && <QuitButton />}
        </div>
      )}
    </Panel>
  );
}

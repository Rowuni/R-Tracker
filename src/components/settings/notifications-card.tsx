import { Bell, BellRing, Power } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Select } from '@/components/ui/field';
import { Spinner, Switch } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';
import { HOURS, formatHour } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSetAutostart, useSetKeepRunning, useSystem, useUpdateNotifications } from '@/lib/queries';

export function NotificationsCard() {
  const { data: system } = useSystem();
  const update = useUpdateNotifications();
  const autostart = useSetAutostart();
  const keepRunning = useSetKeepRunning();
  const confirm = useConfirm();

  const test = async () => {
    try {
      const { sent } = await api.testNotification();
      if (sent) toast.success(t('Notification envoyée : elle doit apparaître dans un coin de l’écran.'));
      else toast.error(t('La notification n’a pas pu s’afficher. Vérifiez qu’elles sont autorisées dans les réglages du système.'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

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

  if (!system) {
    return (
      <Card>
        <CardHeader icon={<Bell />} title={t('Notifications')} />
        <CardBody><Spinner /></CardBody>
      </Card>
    );
  }

  const { notifications } = system;
  const off = !notifications.supported || !notifications.enabled;
  return (
    <Card>
      <CardHeader
        icon={<Bell />}
        title={t('Notifications')}
        description={t('Des rappels du système pour les entretiens et les relances, même quand la fenêtre de R-Tracker est fermée.')}
        action={notifications.supported && (
          <Button size="sm" variant="ghost" onClick={() => void test()} disabled={off}><BellRing /> {t('Essayer')}</Button>
        )}
      />
      <CardBody className="space-y-4">
        {!notifications.supported ? (
          <p className="text-sm text-muted">{t('Les notifications ne sont pas disponibles sur ce système.')}</p>
        ) : (
          <>
            <Switch
              checked={notifications.enabled}
              onChange={(enabled) => update.mutate({ enabled })}
              disabled={update.isPending}
              label={t('Activer les notifications')}
              description={t('Chaque matin, les entretiens du jour et les actions à faire. Rien n’est envoyé les jours sans rien à signaler.')}
            />
            <div className="grid gap-4 pl-0 sm:grid-cols-[12rem_1fr] sm:items-start">
              <Field label={t('Heure du récapitulatif')} htmlFor="notify-hour">
                <Select id="notify-hour" value={notifications.hour} disabled={off} onChange={(e) => update.mutate({ hour: Number(e.target.value) })}>
                  {HOURS.map((h) => <option key={h} value={h}>{formatHour(h)}</option>)}
                </Select>
              </Field>
              <Switch
                className="sm:pt-5"
                checked={notifications.beforeInterview}
                onChange={(beforeInterview) => update.mutate({ beforeInterview })}
                disabled={off || update.isPending}
                label={t('Rappel une heure avant un entretien')}
                description={t('Pour les entretiens et appels notés avec une heure.')}
              />
            </div>
          </>
        )}

        <div className="space-y-3 border-t border-line pt-4">
          {system.autostart.available ? (
            <Switch
              checked={system.autostart.enabled}
              onChange={(enabled) => autostart.mutate(enabled)}
              disabled={autostart.isPending}
              label={t('Lancer R-Tracker à l’ouverture de session')}
              description={t('R-Tracker démarre sans fenêtre, avec son icône près de l’horloge, pour envoyer les notifications et faire les sauvegardes. Cliquez sur l’icône pour l’ouvrir.')}
            />
          ) : (
            <p className="text-xs text-muted">
              {t('Les notifications arrivent tant que R-Tracker est lancé. Avec l’application installée (depuis la page Releases), il peut se lancer seul à l’ouverture de session.')}
            </p>
          )}
          {system.keepRunning.available && (
            <Switch
              checked={system.keepRunning.enabled}
              onChange={(enabled) => keepRunning.mutate(enabled)}
              disabled={keepRunning.isPending}
              label={t('Garder R-Tracker ouvert quand sa fenêtre est fermée')}
              description={t('Il reste près de l’horloge pour envoyer les rappels et lancer les recherches programmées. Désactivé, fermer la fenêtre quitte R-Tracker.')}
            />
          )}
          {system.canQuit && (
            <Button size="sm" variant="ghost" onClick={() => void quit()}><Power /> {t('Arrêter R-Tracker')}</Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

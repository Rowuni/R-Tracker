import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { AppearanceCard } from '@/components/settings/appearance-card';
import { BackupsCard } from '@/components/settings/backups-card';
import { DangerCard } from '@/components/settings/danger-card';
import { ExtensionCard } from '@/components/settings/extension-card';
import { NotificationsCard } from '@/components/settings/notifications-card';
import { SearchesCard } from '@/components/settings/searches-card';
import { ShortcutsCard } from '@/components/settings/shortcuts-card';
import { TrackingCard } from '@/components/settings/tracking-card';
import { Page, PageHeader } from '@/components/ui/misc';
import { t } from '@/lib/i18n';

/** Une ancre (/parametres#sauvegardes) mène à son bloc. */
export function SettingsPage() {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash, key]);
  return (
    <Page>
      <PageHeader title={t('Paramètres')} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4"><TrackingCard /><BackupsCard /><SearchesCard /><ShortcutsCard /></div>
        <div className="min-w-0 space-y-4"><AppearanceCard /><NotificationsCard /><ExtensionCard /><DangerCard /></div>
      </div>
    </Page>
  );
}

import { HelpCard } from '@/components/about/help-card';
import { HistoryCard } from '@/components/about/history-card';
import { LicenseCard } from '@/components/about/license-card';
import { NewsCard } from '@/components/about/news-card';
import { PageHeader } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { useSystem } from '@/lib/queries';
import { CLOSING } from '@/lib/story';

export function AboutPage() {
  const { data: system } = useSystem();
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader title={t('À propos')} description={system && t('Version {0}', system.version)} />
      <div className="space-y-4">
        <HistoryCard />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2"><NewsCard /><HelpCard /></div>
        <LicenseCard />
      </div>
      <p className="mx-auto mt-8 mb-2 max-w-3xl text-center text-sm/6 text-balance text-muted">{CLOSING}</p>
    </div>
  );
}

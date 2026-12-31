import { DataCard } from '@/components/about/data-card';
import { HelpCard } from '@/components/about/help-card';
import { IdentityCard } from '@/components/about/identity-card';
import { LicenseCard } from '@/components/about/license-card';
import { PageHeader } from '@/components/ui/misc';
import { t } from '@/lib/i18n';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader title={t('À propos')} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4"><IdentityCard /><HelpCard /></div>
        <div className="min-w-0 space-y-4"><DataCard /><LicenseCard /></div>
      </div>
    </div>
  );
}

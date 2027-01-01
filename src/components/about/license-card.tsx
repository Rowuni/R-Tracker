import { Check, FileText, ShieldCheck, X } from 'lucide-react';
import { Panel } from '@/components/settings/panel';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { TONES } from '@/lib/tones';
import { ExternalLink } from './external-link';

const RIGHTS: readonly { label: string; allowed: boolean }[] = [
  { label: t('Utiliser'), allowed: true },
  { label: t('Modifier le code'), allowed: true },
  { label: t('Partager'), allowed: true },
  { label: t('Usage commercial'), allowed: false },
];

export function LicenseCard() {
  return (
    <Panel id="licence" title={t('Licence')} action={<span className="text-sm text-muted">CC BY-NC-SA 4.0</span>}>
      <div className="grid items-center gap-5 lg:grid-cols-2 lg:gap-8">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RIGHTS.map(({ label, allowed }) => {
            const Icon = allowed ? Check : X;
            return (
              <li key={label} className={cn('flex flex-col items-center gap-2 rounded-xl px-2 py-3 text-center ring-1', allowed ? 'bg-emerald-500/10 ring-emerald-500/25' : 'bg-rose-500/10 ring-rose-500/25')}>
                <span className={cn('grid size-7 place-items-center rounded-full', TONES[allowed ? 'emerald' : 'rose'].solid)}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="text-sm font-medium text-fg">{label}</span>
                <span className="sr-only">{allowed ? t('Autorisé') : t('Interdit')}</span>
              </li>
            );
          })}
        </ul>
        <div>
          <p className="mb-4 text-sm/6 text-fg">{t('R-Tracker est gratuit. Pour le partager ou le modifier, citez le projet, indiquez vos changements et gardez la même licence.')}</p>
          <div className="flex flex-wrap gap-2">
            <ExternalLink href={repositoryFile('LICENSE')} icon={FileText}>{t('Lire la licence')}</ExternalLink>
            <ExternalLink href={repositoryFile('PRIVACY.md')} icon={ShieldCheck}>{t('Politique de confidentialité')}</ExternalLink>
          </div>
        </div>
      </div>
    </Panel>
  );
}

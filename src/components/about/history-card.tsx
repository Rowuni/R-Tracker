import { Logo } from '@/components/layout/sidebar';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { MILESTONES } from '@/lib/story';
import { TONES } from '@/lib/tones';

function Timeline() {
  return (
    <ol aria-label={t('Les grandes étapes')}>
      {MILESTONES.map(({ version, tone, title, detail }) => (
        <li key={version} className="relative flex items-start gap-4 pb-6 before:absolute before:inset-y-0 before:left-6 before:w-px before:bg-line last:pb-0 last:before:hidden">
          <span className={cn('relative flex h-7 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums', TONES[tone].solid)}>{version}</span>
          <div className="min-w-0 pt-0.5">
            <h3 className="font-semibold text-fg">{title}</h3>
            <p className="text-sm text-muted">{detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function HistoryCard() {
  return (
    <section id="histoire" className="rounded-2xl bg-surface p-5 ring-1 ring-line sm:p-8">
      <div className="mb-6 flex items-center gap-4">
        <Logo className="size-12 shrink-0" />
        <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">{t('Histoire du R-Tracker')}</h2>
      </div>
      <Timeline />
    </section>
  );
}

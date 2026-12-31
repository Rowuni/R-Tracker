import { Logo } from '@/components/layout/sidebar';
import { t } from '@/lib/i18n';
import { MILESTONES, STORY } from '@/lib/story';

function Timeline() {
  return (
    <ol aria-label={t('Les grandes étapes')}>
      {MILESTONES.map(({ version, title, detail }) => (
        <li key={version} className="relative flex items-start gap-4 pb-6 before:absolute before:inset-y-0 before:left-6 before:w-px before:bg-line last:pb-0 last:before:hidden">
          <span className="relative flex h-7 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-fg tabular-nums">{version}</span>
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
      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-14">
        <div className="space-y-4 text-base/7 text-fg">{STORY.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
        <Timeline />
      </div>
    </section>
  );
}

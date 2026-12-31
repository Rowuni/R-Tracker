import { useState } from 'react';
import type { Progress } from '@shared/progress';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { IconId } from '../../core/bitmap';
import { Emblem } from '../dossier/crest';
import { PixelIcon } from '../pixels';
import { PANEL_NAMES } from '../texts';
import { SearchStats } from './search';
import { TownStats } from './town';

type Tab = 'search' | 'town';
const TABS: readonly (readonly [id: Tab, icon: IconId, label: string])[] = [['search', 'center', t('Ma recherche')], ['town', 'fox', t('Mon renard')]];

/** Les statistiques, sur le tableau de la mairie : le suivi d'un côté, le jeu de l'autre. */
export function StatsPanel(props: Parameters<typeof TownStats>[0]) {
  const [tab, setTab] = useState<Tab>('search');
  return (
    <div className="@container flex min-h-0 flex-1 flex-col overflow-y-auto">
      <Heading progress={props.data.progress} />
      <div className="flex flex-1 flex-col gap-4 p-4 @xl:px-6">
        <div role="group" aria-label={PANEL_NAMES.stats} className="flex flex-wrap gap-2">
          {TABS.map(([id, icon, label]) => <button key={id} type="button" aria-pressed={id === tab} className={cn('g-btn', id === tab && 'g-btn-main')} onClick={() => setTab(id)}><PixelIcon id={icon} className="size-6" /> {label}</button>)}
        </div>
        {tab === 'search' ? <SearchStats /> : <TownStats {...props} />}
      </div>
    </div>
  );
}

function Heading({ progress }: { progress: Progress | null }) {
  const { level, levelXp, levelSize, xp } = progress ?? { level: 1, levelXp: 0, levelSize: 1, xp: 0 };
  return (
    <header className="flex shrink-0 items-center gap-4 border-b-4 border-(--g-ink) bg-(--g-orange) px-4 py-3 @xl:px-6">
      <Emblem text={String(level)} color={0x2b3347} />
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-[1.75rem] leading-tight font-bold">{PANEL_NAMES.stats}</h3>
        <p className="font-display font-bold">{t('Niveau {0}', level)}, {t('{0} XP', formatNumber(xp, 0))}</p>
        <div className="mt-1.5 flex max-w-md items-center gap-3">
          <div className="h-4 flex-1 border-3 border-(--g-ink) bg-white"><div className="h-full bg-(--g-teal)" style={{ width: `${(levelXp / levelSize) * 100}%` }} /></div>
          <span className="shrink-0 text-sm font-semibold">{t('encore {0} XP', formatNumber(levelSize - levelXp, 0))}</span>
        </div>
      </div>
    </header>
  );
}

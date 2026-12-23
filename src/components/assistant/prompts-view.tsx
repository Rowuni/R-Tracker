import { Building2, FileSpreadsheet, ListChecks, MailCheck, MessagesSquare, PenLine, Search, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SearchProfile } from '@shared/profile';
import type { PromptDefinition, PromptId } from '@shared/prompts';
import { offerTitle } from '@shared/text';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { PROMPTS } from '@/lib/labels';
import { useApplications } from '@/lib/queries';
import { Card } from '../ui/card';
import { Field, Select } from '../ui/field';
import { AiPicker, chatTarget, useChosenAi } from './ai-picker';
import { PromptPanel } from './prompt-panel';

const ICONS: Readonly<Record<PromptId, LucideIcon>> = {
  search: Search,
  companies: Building2,
  triage: ListChecks,
  convert: FileSpreadsheet,
  letter: PenLine,
  interview: MessagesSquare,
  follow_up: MailCheck,
};

/** La recherche a sa propre page. */
const GROUPS: readonly { title: string; prompts: readonly PromptDefinition[] }[] = [
  { title: t('Pour une candidature'), prompts: PROMPTS.filter((p) => p.scope === 'application') },
  { title: t('Pour trouver des offres'), prompts: PROMPTS.filter((p) => p.scope === 'search' && p.id !== 'search') },
  { title: t('Pour reprendre un ancien suivi'), prompts: PROMPTS.filter((p) => p.scope === 'data') },
];

function PromptIcon({ id, selected = false }: { id: PromptId; selected?: boolean }) {
  const Icon = ICONS[id];
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', selected ? 'bg-accent text-accent-fg' : 'bg-subtle text-muted')}>
      <Icon className="size-4.5" />
    </span>
  );
}

function PromptMenu({ selected, onSelect }: { selected: PromptId; onSelect: (prompt: PromptDefinition) => void }) {
  return (
    <Card className="p-3 lg:sticky lg:top-6">
      <nav aria-label={t('Prompts')} className="space-y-4">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1 px-2 pt-1 text-xs font-medium text-muted">{group.title}</p>
            <ul className="grid gap-1 sm:grid-cols-3 lg:grid-cols-1">
              {group.prompts.map((p) => (
                <li key={p.id}>
                  <button
                    type="button" onClick={() => onSelect(p)} aria-pressed={selected === p.id}
                    className={cn('flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors', selected === p.id ? 'bg-accent/10' : 'hover:bg-subtle')}
                  >
                    <PromptIcon id={p.id} selected={selected === p.id} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-fg">{p.title}</span>
                      <span className="hidden text-xs text-muted lg:block">{p.description}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </Card>
  );
}

function ApplicationPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data: apps = [] } = useApplications();
  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [apps]);
  return (
    <Field label={t('Candidature concernée')} htmlFor="prompt-app" className="max-w-md">
      <Select id="prompt-app" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('Choisir une candidature…')}</option>
        {sorted.map((a) => <option key={a.id} value={a.id}>{offerTitle(a)}</option>)}
      </Select>
    </Field>
  );
}

export function PromptsView({ profile }: { profile: SearchProfile }) {
  const [selected, setSelected] = useState<PromptDefinition>(GROUPS[0].prompts[0]);
  const [applicationId, setApplicationId] = useState('');
  const { data: apps = [] } = useApplications();
  const [ai, setAi] = useChosenAi();
  const application = selected.scope === 'application' ? apps.find((a) => a.id === applicationId) : undefined;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <PromptMenu selected={selected.id} onSelect={setSelected} />
      <Card className="min-w-0 space-y-6 p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-fg">{selected.title}</h2>
          <p className="mt-1 text-sm text-muted">{selected.description}</p>
        </div>
        {selected.scope === 'application' && <ApplicationPicker value={applicationId} onChange={setApplicationId} />}
        <AiPicker compact value={ai} onChange={setAi} />
        <div className="border-t border-line pt-6">
          <PromptPanel key={selected.id} prompt={selected} profile={profile} target={chatTarget(ai)} application={application} />
        </div>
      </Card>
    </div>
  );
}

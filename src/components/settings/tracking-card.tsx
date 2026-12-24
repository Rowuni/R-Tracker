import { Minus, Square, X } from 'lucide-react';
import { useMemo } from 'react';
import { todayISO } from '@shared/dates';
import type { Settings } from '@shared/schema';
import { computeStats } from '@shared/stats';
import { Switch } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { useApplications, useEvents, usePipeline, useSettings, useUpdateSettings } from '@/lib/queries';
import { InlineSelect, Panel } from './panel';

type NumberKey = Exclude<keyof Settings, 'language' | 'progress'>;

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const CHOICES: Readonly<Record<NumberKey, readonly number[]>> = {
  weeklyGoal: [...upTo(0, 20), 25, 30, 40, 50, 75, 100],
  weeklyTriageGoal: [0, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500],
  followUpDays: [...upTo(1, 21), 25, 30, 45, 60, 90],
  noAnswerWeeks: [...upTo(0, 12), 16, 20, 26],
};

function choiceLabel(id: NumberKey, n: number): string {
  switch (id) {
    case 'weeklyGoal':
    case 'weeklyTriageGoal': return n === 0 ? t('Aucun objectif') : String(n);
    case 'followUpDays': return n === 1 ? t('1 jour') : t('{0} jours', n);
    case 'noAnswerWeeks': return n === 0 ? t('Jamais') : n === 1 ? t('1 semaine') : t('{0} semaines', n);
  }
}

/** Le choix s'affiche aussitôt, avant même d'être enregistré. */
function useNumberSetting(id: NumberKey): [number, (value: number) => void] {
  const saved = useSettings()[id];
  const update = useUpdateSettings();
  const pending = update.isPending ? update.variables[id] : undefined;
  return [pending ?? saved, (value) => update.mutate({ [id]: value })];
}

interface NumberSelectProps {
  id: NumberKey;
  label: string;
  value: number;
  onChange: (value: number) => void;
}

function NumberSelect({ id, label, value, onChange }: NumberSelectProps) {
  // Une valeur enregistrée hors de la liste reste affichée.
  const choices = [...new Set([...CHOICES[id], value])].sort((a, b) => a - b);
  return (
    <InlineSelect aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {choices.map((n) => <option key={n} value={n}>{choiceLabel(id, n)}</option>)}
    </InlineSelect>
  );
}

function GoalCard({ id, title, done }: { id: 'weeklyGoal' | 'weeklyTriageGoal'; title: string; done: number }) {
  const [goal, setGoal] = useNumberSetting(id);
  const percent = goal > 0 ? Math.min(100, (done / goal) * 100) : 0;
  return (
    <div className="flex flex-col justify-between rounded-lg bg-surface p-3 ring-1 ring-line">
      <div className="text-xs text-muted">{title}</div>
      <div>
        <div className="my-2 flex items-center gap-2 text-sm text-fg">
          {goal > 0 && <><span className="font-semibold tabular-nums">{done}</span><span className="text-muted">{t('sur')}</span></>}
          <NumberSelect id={id} label={title} value={goal} onChange={setGoal} />
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} /></div>
      </div>
    </div>
  );
}

function DelayRow({ id, label }: { id: 'followUpDays' | 'noAnswerWeeks'; label: string }) {
  const [value, setValue] = useNumberSetting(id);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5 text-sm font-medium text-fg">
      <span>{t('{0} :', label)}</span><NumberSelect id={id} label={label} value={value} onChange={setValue} />
    </div>
  );
}

function ProgressSwitch() {
  const { progress } = useSettings();
  const update = useUpdateSettings();
  return (
    <Switch
      className="mt-4" checked={update.isPending ? (update.variables.progress ?? progress) : progress} disabled={update.isPending}
      onChange={(enabled) => update.mutate({ progress: enabled })}
      label={t('Afficher mon niveau et mes succès sur le tableau de bord')}
    />
  );
}

/** Le tableau de bord en petit : les objectifs et les délais se règlent dedans. */
export function TrackingCard() {
  const { data: apps } = useApplications();
  const { data: events } = useEvents();
  const pipeline = usePipeline();
  const today = todayISO();
  const stats = useMemo(() => computeStats(apps ?? [], events ?? [], today, pipeline), [apps, events, today, pipeline]);
  return (
    <Panel id="suivi" title={t('Suivi et objectifs')}>
      <div className="overflow-hidden rounded-xl bg-canvas shadow-md ring-1 ring-line">
        <div className="flex h-9 items-center gap-2 bg-accent px-3 text-xs font-semibold text-accent-fg" aria-hidden>
          <span className="mr-auto">R-Tracker</span><Minus className="size-3.5" /><Square className="size-2.5" /><X className="size-3.5" />
        </div>
        <div className="space-y-3 p-3 sm:p-4">
          <h3 className="font-display font-semibold text-fg">{t('Cette semaine')}</h3>
          <div className="grid grid-cols-2 gap-3">
            <GoalCard id="weeklyGoal" title={t('Objectif de candidatures envoyées')} done={stats.weekly.at(-1)?.count ?? 0} />
            <GoalCard id="weeklyTriageGoal" title={t('Objectif d’offres triées')} done={stats.triageWeekly.at(-1)?.count ?? 0} />
          </div>
          <div className="divide-y divide-line rounded-lg bg-surface ring-1 ring-line">
            <DelayRow id="followUpDays" label={t('Rappel de relance après')} />
            <DelayRow id="noAnswerWeeks" label={t('Classer une candidature sans réponse après')} />
          </div>
        </div>
      </div>
      <ProgressSwitch />
    </Panel>
  );
}

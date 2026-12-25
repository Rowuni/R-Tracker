import type { Settings } from '@shared/schema';
import { t } from '@/lib/i18n';
import { useSettings, useUpdateSettings } from '@/lib/queries';
import { InlineSelect, Panel } from './panel';
import { SettingRow } from './setting-row';

type NumberKey = Exclude<keyof Settings, 'language'>;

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

function NumberRow({ id, label }: { id: NumberKey; label: string }) {
  const [value, setValue] = useNumberSetting(id);
  // Une valeur enregistrée hors de la liste reste affichée.
  const choices = [...new Set([...CHOICES[id], value])].sort((a, b) => a - b);
  return (
    <SettingRow label={label} htmlFor={`setting-${id}`}>
      <InlineSelect id={`setting-${id}`} value={value} onChange={(e) => setValue(Number(e.target.value))}>
        {choices.map((n) => <option key={n} value={n}>{choiceLabel(id, n)}</option>)}
      </InlineSelect>
    </SettingRow>
  );
}

export function TrackingCard() {
  return (
    <Panel id="suivi" title={t('Suivi et objectifs')}>
      <div className="space-y-3">
        <NumberRow id="weeklyGoal" label={t('Objectif de candidatures envoyées par semaine')} />
        <NumberRow id="weeklyTriageGoal" label={t('Objectif d’offres triées par semaine')} />
        <NumberRow id="followUpDays" label={t('Rappel de relance après')} />
        <NumberRow id="noAnswerWeeks" label={t('Classer une candidature sans réponse après')} />
      </div>
    </Panel>
  );
}

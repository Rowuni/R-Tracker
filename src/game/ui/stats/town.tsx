import { useState } from 'react';
import { isUnlocked } from '@shared/progress';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { IconId } from '../../core/bitmap';
import { DUCKLINGS } from '../../quests';
import { loadSave, purse, type Save } from '../../save';
import type { TallyId } from '../../tally';
import type { CityData } from '../city/use-city-data';
import { Card } from '../dossier/card';
import { Bars, Figures } from './tiles';

const WAYS: readonly (readonly [id: TallyId, icon: IconId, label: string])[] = [
  ['walked', 'paw', t('À pattes')], ['cycled', 'bike', t('À vélo')], ['driven', 'car', t('En voiture')], ['flown', 'propeller', t('Dans les airs')], ['swum', 'swim', t('À la nage')],
];

/** Des mètres, puis des kilomètres. */
export const distance = (meters: number): string => (meters < 1000 ? t('{0} m', Math.round(meters)) : t('{0} km', formatNumber(meters / 1000)));
/** Des minutes, puis des heures et des minutes. */
export function playtime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? t('{0} min', minutes) : t('{0} h {1} min', Math.floor(minutes / 60), minutes % 60);
}

interface TownStatsProps {
  save: Pick<Save, 'grapes' | 'spent' | 'ducklings' | 'trained' | 'visited'>;
  data: Pick<CityData, 'companies' | 'progress' | 'search'>;
}

/** Ce que le renard a fait en ville. */
export function TownStats({ save, data: { companies, progress, search } }: TownStatsProps) {
  // Relu à l'ouverture : les compteurs s'enregistrent sans redessiner l'interface.
  const [tally] = useState(() => loadSave().tally);
  const total = WAYS.reduce((sum, [id]) => sum + tally[id], 0);
  const seen = new Set(search === null ? [] : save.visited[search]);
  const achievements = progress?.achievements ?? [];
  const count = (value: number) => formatNumber(value, 0);
  return (
    <>
      <Figures figures={[
        { icon: 'clock', label: t('Temps de jeu'), value: playtime(tally.seconds) },
        { icon: 'folder', label: t('Entreprises visitées'), value: count(companies.filter(({ key }) => seen.has(key)).length), detail: t('sur {0} en ville', count(companies.length)) },
        { icon: 'grapes', label: t('Raisins ramassés'), value: count(save.grapes.total), detail: t('{0} en poche', count(purse(save))) },
        { icon: 'duckling', label: t('Canetons retrouvés'), value: count(save.ducklings.length), detail: t('sur {0}', DUCKLINGS) },
        { icon: 'hall', label: t('Succès'), value: count(achievements.filter(isUnlocked).length), detail: t('sur {0}', achievements.length) },
      ]} />
      <Card title={t('Distance parcourue, {0}', distance(total))} icon="pin">
        <Bars label={t('Distance parcourue')} bars={WAYS.map(([id, icon, label]) => ({ key: id, icon, label, size: tally[id], value: distance(tally[id]) }))} />
      </Card>
      <Figures figures={[
        { icon: 'triage', label: t('Offres trouvées en ville'), value: count(tally.offers) },
        { icon: 'cafe', label: t('Séries au café'), value: count(save.trained) },
        { icon: 'bus', label: t('Trajets en bus'), value: count(tally.buses) },
        { icon: 'jump', label: t('Sauts'), value: count(tally.jumps) },
        { icon: 'bush', label: t('Buissons écrasés'), value: count(tally.bushes) },
        { icon: 'rocket', label: t('Fusées tirées'), value: count(tally.rockets) },
        { icon: 'bed', label: t('Siestes'), value: count(tally.naps) },
      ]} />
    </>
  );
}

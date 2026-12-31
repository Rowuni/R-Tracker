import { UNKNOWN_SOURCE, type BreakdownRow, type FunnelKey, type Insights } from '@shared/insights';
import type { WorkMode } from '@shared/work';
import { t, tl } from './i18n';
import { WORK_MODE_LABELS } from './labels';

/** Sous ce nombre d'envois, un taux ne veut rien dire. */
export const MIN_SAMPLE = 3;

export const FUNNEL_LABELS: Readonly<Record<FunnelKey, string>> = {
  sent: t('Envoyées'),
  responded: t('Réponses'),
  interviews: t('Entretiens'),
  offers: t('Propositions'),
  accepted: t('Acceptées'),
};

export const BUCKET_LABELS: Readonly<Record<string, string>> = {
  week: t('Moins d’une semaine'),
  'two-weeks': t('1 à 2 semaines'),
  month: t('2 à 4 semaines'),
  'two-months': t('1 à 2 mois'),
  later: t('Plus de 2 mois'),
};

export type Dimension = 'source' | 'tag' | 'workMode';

export const DIMENSIONS: Readonly<Record<Dimension, { option: string; header: string; rows: (i: Insights) => readonly BreakdownRow[]; label: (key: string) => string }>> = {
  source: { option: t('Sources'), header: t('Source'), rows: (i) => i.bySource, label: (key) => (key === '' ? tl(UNKNOWN_SOURCE) : key) },
  tag: { option: t('Étiquettes'), header: t('Étiquette'), rows: (i) => i.byTag, label: (key) => key },
  workMode: {
    option: t('Télétravail'), header: t('Mode de travail'), rows: (i) => i.byWorkMode,
    label: (key) => (key === '' ? t('Non précisé') : WORK_MODE_LABELS[key as WorkMode]),
  },
};
export const DIMENSION_IDS = Object.keys(DIMENSIONS) as readonly Dimension[];

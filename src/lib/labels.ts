/**
 * Libellés du code partagé (rédigés en français, aussi utilisés par le serveur),
 * traduits une fois pour toutes dans la langue de l'interface.
 */
import * as mapping from '@shared/import/mapping';
import * as pipeline from '@shared/pipeline';
import * as profile from '@shared/profile';
import * as prompts from '@shared/prompts';
import * as schema from '@shared/schema';
import * as work from '@shared/work';
import { localizeColumn } from '@shared/i18n';
import { LANG, t, tl } from './i18n';

function localize<K extends string | number>(record: Readonly<Record<K, string>>): Readonly<Record<K, string>> {
  return Object.fromEntries(Object.entries(record).map(([key, label]) => [key, tl(label as string)])) as Record<K, string>;
}

export const WORK_MODE_LABELS = localize(work.WORK_MODE_LABELS);
export const EVENT_TYPE_LABELS = localize(schema.EVENT_TYPE_LABELS);
export const IMPORT_FIELD_LABELS = localize(mapping.IMPORT_FIELD_LABELS);
export const GROUP_LABELS = localize(pipeline.GROUP_LABELS);
export const TONE_LABELS = localize(pipeline.TONE_LABELS);
export const CONTRACT_LABELS = localize(profile.CONTRACT_LABELS);
export const COMPANY_TYPE_LABELS = localize(profile.COMPANY_TYPE_LABELS);
export const CRITERION_LABELS = localize(profile.CRITERION_LABELS);
export const IMPORTANCE_LABELS = localize(profile.IMPORTANCE_LABELS);

export const PHASE_META: typeof pipeline.PHASE_META = Object.fromEntries(
  Object.entries(pipeline.PHASE_META).map(([phase, meta]) => [phase, { ...meta, label: tl(meta.label), hint: tl(meta.hint) }]),
) as typeof pipeline.PHASE_META;

export const SUGGESTED_COLUMNS = pipeline.SUGGESTED_COLUMNS.map((c) => ({ ...c, label: tl(c.label), description: tl(c.description) }));

/** Prompts : titres et descriptions traduits, texte généré dans la langue de l'interface. */
export const PROMPTS: readonly prompts.PromptDefinition[] = prompts.PROMPTS.map((p) => ({
  ...p,
  title: tl(p.title),
  description: tl(p.description),
  build: (ctx, options) => p.build({ ...ctx, lang: LANG }, options),
}));

export function getPrompt(id: prompts.PromptId): prompts.PromptDefinition {
  return PROMPTS.find((p) => p.id === id) ?? prompts.getPrompt(id);
}

/** Colonne de l'utilisateur dans la langue de l'interface (voir localizeColumn). */
export const localColumn = <C extends { label: string; description: string }>(column: C): C => localizeColumn(column, LANG);

/** Titres d'événements écrits par le serveur (« Postulée → Entretien », « Candidature ajoutée »…). */
export function eventTitle(title: string): string {
  if (LANG === 'fr') return title;
  const steps = title.split(' → ');
  if (steps.length === 2) return steps.map(tl).join(' → ');
  const status = /^Statut : (.+)$/.exec(title);
  if (status) return t('Statut : {0}', tl(status[1]));
  return tl(title);
}

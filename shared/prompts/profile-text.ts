import { translator, type Language } from '../i18n';
import {
  COMPANY_TYPE_LABELS,
  CONTRACT_LABELS,
  CRITERIA,
  CRITERION_LABELS,
  type Criterion,
  type Importance,
  type SearchProfile,
} from '../profile';
import { WORK_MODE_LABELS } from '../work';

export interface WeightedCriterion {
  label: string;
  value: string;
  importance: Importance;
}

function criterionValue(profile: SearchProfile, criterion: Criterion, lang: Language): string {
  const tr = translator(lang);
  switch (criterion) {
    case 'workMode':
      return profile.workModes.map((m) => tr(WORK_MODE_LABELS[m])).join(tr(' ou '));
    case 'dates':
      return [profile.startDate && tr('début {0}', profile.startDate), profile.duration && tr('durée {0}', profile.duration)]
        .filter(Boolean)
        .join(', ');
    case 'salary':
      return profile.salary;
    case 'companyTypes':
      return profile.companyTypes.map((type) => tr(COMPANY_TYPE_LABELS[type])).join(', ');
    default:
      return profile[criterion].join(', ');
  }
}

/** Critères renseignés et non « peu importe », du plus au moins important. */
export function weightedCriteria(profile: SearchProfile, lang: Language = 'fr'): WeightedCriterion[] {
  return CRITERIA.map((c) => ({
    label: translator(lang)(CRITERION_LABELS[c]),
    value: criterionValue(profile, c, lang),
    importance: profile.weights[c],
  }))
    .filter((c) => c.value !== '' && c.importance > 0)
    .sort((a, b) => b.importance - a.importance);
}

const GROUPS: readonly [Importance, string][] = [
  [3, 'Indispensable (une offre qui ne le respecte pas est à écarter)'],
  [2, 'Important (2 points chacun)'],
  [1, 'Un plus (1 point chacun)'],
];

export function describeSituation(profile: SearchProfile, lang: Language = 'fr'): string {
  const tr = translator(lang);
  const lines = [tr('- Contrat recherché : {0}', tr(CONTRACT_LABELS[profile.contract]))];
  if (profile.background) lines.push(tr('- Ma situation : {0}', profile.background));
  if (profile.languages.length > 0) lines.push(tr('- Langues de travail : {0}', profile.languages.join(', ')));
  return lines.join('\n');
}

/** `fallback` : phrase utilisée quand le profil n'a aucun critère, adaptée à ce que le prompt demande. */
export function describeCriteria(profile: SearchProfile, lang: Language = 'fr', fallback = 'Aucun critère précis : propose des offres variées.'): string {
  const tr = translator(lang);
  const criteria = weightedCriteria(profile, lang);
  const blocks = GROUPS.map(([level, title]) => {
    const items = criteria.filter((c) => c.importance === level);
    return items.length === 0 ? '' : `${tr('{0} :', tr(title))}\n${items.map((c) => tr('- {0} : {1}', c.label, c.value)).join('\n')}`;
  });
  if (profile.exclusions.length > 0) blocks.push(`${tr('À écarter absolument :')}\n- ${profile.exclusions.join('\n- ')}`);
  if (profile.extra) blocks.push(`${tr('Précisions :')}\n${profile.extra}`);
  return blocks.filter(Boolean).join('\n\n') || tr(fallback);
}

export function describeScoring(profile: SearchProfile, lang: Language = 'fr'): string {
  const tr = translator(lang);
  const scored = weightedCriteria(profile, lang).filter((c) => c.importance < 3);
  if (scored.length === 0) return tr('Note d’intérêt : mets 3 par défaut, 4 ou 5 si l’offre correspond particulièrement bien à ma situation.');
  const total = scored.reduce((sum, c) => sum + c.importance, 0);
  return [
    tr('Note d’intérêt, de 1 à 5 par pas de 0,5 : 1 + 4 × (points obtenus ÷ {0}).', total),
    tr('Un critère rempli donne tous ses points ; un critère partiellement rempli ou non précisé dans l’annonce en donne la moitié.'),
  ].join(' ');
}

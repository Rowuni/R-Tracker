import { translator, type Language } from '../i18n';
import {
  COMPANY_TYPE_LABELS,
  CONTRACTS,
  CONTRACT_LABELS,
  CRITERIA,
  CRITERION_LABELS,
  MANDATORY,
  TRANSPORTS,
  TRANSPORT_LABELS,
  formatTravelTime,
  hasDuration,
  searchedRoles,
  usefulExtra,
  type Criterion,
  type Importance,
  type SearchProfile,
} from '../profile';
import { WORK_MODES, WORK_MODE_LABELS } from '../work';

export interface WeightedCriterion {
  label: string;
  value: string;
  importance: Importance;
}

export function describeContracts(profile: SearchProfile, lang: Language = 'fr'): string {
  const tr = translator(lang);
  const contracts = CONTRACTS.filter((c) => profile.contracts.includes(c));
  return contracts.length === 0 ? tr('tous types de contrat') : contracts.map((c) => tr(CONTRACT_LABELS[c])).join(tr(' ou '));
}

/** La ville compte-t-elle dans la recherche ? */
export const hasCity = (profile: SearchProfile): boolean => profile.city !== '' && profile.weights.city > 0;

function commute(profile: SearchProfile, lang: Language): string {
  if (profile.city === '') return '';
  const tr = translator(lang);
  const transports = TRANSPORTS.filter((v) => profile.transports.includes(v)).map((v) => tr(TRANSPORT_LABELS[v]));
  return [
    tr('autour de {0}, où j’habite', profile.city),
    profile.maxTravelMinutes !== null && tr('{0} de trajet maximum par aller', formatTravelTime(profile.maxTravelMinutes)),
    transports.length === 1 && tr('déplacements : {0}', transports[0]),
    transports.length > 1 && tr('déplacements : {0} (compte le plus rapide)', transports.join(tr(' ou '))),
  ].filter(Boolean).join(', ');
}

/** Une seule des valeurs suffit : sans le dire, l'IA peut les exiger toutes. */
function anyOf(values: readonly string[], tr: ReturnType<typeof translator>): string {
  return values.length > 1 ? tr('au moins un parmi : {0}', values.join(', ')) : (values[0] ?? '');
}

function duration(profile: SearchProfile, tr: ReturnType<typeof translator>): string {
  if (profile.duration === '' || !hasDuration(profile)) return '';
  const permanentToo = profile.contracts.length === 0 || profile.contracts.includes('permanent');
  return permanentToo
    ? tr('durée {0} (sans objet pour un CDI, qui remplit ce critère)', profile.duration)
    : tr('durée {0}', profile.duration);
}

function criterionValue(profile: SearchProfile, criterion: Criterion, lang: Language): string {
  const tr = translator(lang);
  switch (criterion) {
    case 'city':
      return commute(profile, lang);
    case 'workMode':
      // Tout accepter ne trie rien.
      return profile.workModes.length === WORK_MODES.length ? '' : profile.workModes.map((m) => tr(WORK_MODE_LABELS[m])).join(tr(' ou '));
    case 'dates':
      return [profile.startDate && tr('début {0}', profile.startDate), duration(profile, tr)]
        .filter(Boolean)
        .join(', ');
    case 'salary':
      return profile.salary;
    case 'companyTypes':
      return anyOf(profile.companyTypes.map((type) => tr(COMPANY_TYPE_LABELS[type])), tr);
    case 'sectors':
      return anyOf(profile.sectors, tr);
  }
}

export function weightedCriteria(profile: SearchProfile, lang: Language = 'fr'): WeightedCriterion[] {
  return CRITERIA.map((c) => ({
    label: translator(lang)(c === 'city' ? 'Lieu' : CRITERION_LABELS[c]),
    value: criterionValue(profile, c, lang),
    importance: profile.weights[c],
  }))
    .filter((c) => c.value !== '' && c.importance > 0)
    .sort((a, b) => b.importance - a.importance);
}

const GROUPS: readonly [Importance, string][] = [
  [4, 'Obligatoire (à écarter seulement si l’annonce le contredit clairement)'],
  [3, 'Important (3 points chacun)'],
  [2, 'Souhaité (2 points chacun)'],
  [1, 'Un plus (1 point chacun)'],
];

export function describeSituation(profile: SearchProfile, lang: Language = 'fr'): string {
  const tr = translator(lang);
  const lines = [tr('- Contrat recherché : {0}', describeContracts(profile, lang))];
  const roles = searchedRoles(profile);
  if (roles.length > 0) lines.unshift(tr('- Métier recherché : {0}', roles.join(tr(' ou '))));
  if (profile.background) lines.push(tr('- Formation, expérience et compétences : {0}', profile.background));
  if (profile.languages.length > 0) lines.push(tr('- Langues de travail : {0}', profile.languages.join(', ')));
  return lines.join('\n');
}

export function describeCriteria(profile: SearchProfile, lang: Language = 'fr', fallback = 'Aucun critère précis : propose des offres variées.'): string {
  const tr = translator(lang);
  const criteria = weightedCriteria(profile, lang);
  const blocks = GROUPS.map(([level, title]) => {
    const items = criteria.filter((c) => c.importance === level);
    return items.length === 0 ? '' : `${tr('{0} :', tr(title))}\n${items.map((c) => tr('- {0} : {1}', c.label, c.value)).join('\n')}`;
  });
  if (profile.exclusions.length > 0) blocks.push(`${tr('À écarter absolument :')}\n- ${profile.exclusions.join('\n- ')}`);
  const extra = usefulExtra(profile);
  if (extra) blocks.push(`${tr('Précisions :')}\n${extra}`);
  return blocks.filter(Boolean).join('\n\n') || tr(fallback);
}

export function describeScoring(profile: SearchProfile, lang: Language = 'fr'): string {
  const tr = translator(lang);
  const criteria = weightedCriteria(profile, lang);
  const scored = criteria.filter((c) => c.importance < MANDATORY);
  const doubt = [
    profile.roles.length > 0 && tr('Retire 1 point, sans descendre sous 1, si le métier est seulement voisin de celui que je cherche.'),
    criteria.length > scored.length && tr('Retire 1 point, sans descendre sous 1, si un critère obligatoire n’est rempli qu’en partie ou reste à vérifier.'),
  ].filter((rule) => rule !== false);
  if (scored.length === 0) {
    return [tr('Note d’intérêt : mets 3 par défaut, 4 ou 5 si l’offre correspond particulièrement bien à mon profil.'), ...doubt].join(' ');
  }
  const total = scored.reduce((sum, c) => sum + c.importance, 0);
  return [
    tr('Note d’intérêt, de 1 à 5 : 1 + 4 × (points obtenus ÷ {0}), arrondie au demi-point le plus proche.', total),
    tr('Un critère rempli donne tous ses points ; un critère partiellement rempli ou non précisé dans l’annonce en donne la moitié.'),
    ...doubt,
  ].join(' ');
}

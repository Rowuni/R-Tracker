import type { AchievementId, XpSource } from '@shared/progress';
import { t } from '@/lib/i18n';

export const ACHIEVEMENT_LABELS: Readonly<Record<AchievementId, string>> = {
  'sent-1': t('Première candidature'),
  'sent-10': t('{0} candidatures', 10),
  'sent-25': t('{0} candidatures', 25),
  'sent-50': t('{0} candidatures', 50),
  'sent-100': t('{0} candidatures', 100),
  'triaged-10': t('{0} offres triées', 10),
  'triaged-50': t('{0} offres triées', 50),
  'triaged-200': t('{0} offres triées', 200),
  'responded-1': t('Première réponse'),
  'interviewed-1': t('Premier entretien'),
  'interviewed-5': t('{0} entretiens', 5),
  'offered-1': t('Première proposition'),
  'accepted-1': t('Offre acceptée'),
  'followUp-1': t('Première relance'),
  'rejected-1': t('Premier refus'),
  'declined-1': t('Proposition refusée par vous'),
};

export const ACHIEVEMENT_GROUPS: readonly { label: string; ids: readonly AchievementId[] }[] = [
  { label: t('Candidatures envoyées'), ids: ['sent-1', 'sent-10', 'sent-25', 'sent-50', 'sent-100'] },
  { label: t('Offres triées'), ids: ['triaged-10', 'triaged-50', 'triaged-200'] },
  { label: t('Étapes'), ids: ['responded-1', 'interviewed-1', 'interviewed-5', 'offered-1', 'accepted-1'] },
  { label: t('Persévérance'), ids: ['followUp-1', 'rejected-1', 'declined-1'] },
];

export const XP_LABELS: Readonly<Record<XpSource, string>> = {
  triaged: t('Offre triée'),
  followUp: t('Relance'),
  sent: t('Candidature envoyée'),
  responded: t('Réponse reçue, même un refus'),
  interviewed: t('Entretien obtenu'),
  offered: t('Proposition reçue'),
  accepted: t('Offre acceptée'),
};

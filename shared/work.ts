export const WORK_MODES = ['onsite', 'hybrid', 'remote'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const WORK_MODE_LABELS: Readonly<Record<WorkMode, string>> = {
  onsite: 'Présentiel',
  hybrid: 'Hybride',
  remote: 'Télétravail',
};

export const COMMON_SOURCES: readonly string[] = [
  'LinkedIn',
  'Welcome to the Jungle',
  'Indeed',
  'JobTeaser',
  'HelloWork',
  'APEC',
  'Glassdoor',
  'Site carrière',
  'Candidature spontanée',
  'Réseau / Cooptation',
  'Forum / Salon',
  'École',
];

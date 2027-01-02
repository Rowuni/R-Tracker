export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

/** Saison des météorologues : elle commence le premier du mois, le 1er décembre pour l'hiver. `day` : AAAA-MM-JJ. */
export const seasonOn = (day: string): Season => SEASONS[Math.floor((Number(day.slice(5, 7)) % 12) / 3)] ?? 'summer';

/** `date` : la ville suit le calendrier ; sinon, elle garde toujours la même saison. */
export const SEASON_MODES = ['date', ...SEASONS] as const;
export type SeasonMode = (typeof SEASON_MODES)[number];
export const currentSeason = (day: string, mode: SeasonMode): Season => (mode === 'date' ? seasonOn(day) : mode);

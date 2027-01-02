/** Couleurs pleines de la page À propos. Toutes restent lisibles sous un texte blanc, en clair comme en sombre. */
export const TONES = {
  blue: { solid: 'bg-blue-600 text-white', hover: 'hover:ring-blue-600 dark:hover:ring-blue-400' },
  sky: { solid: 'bg-sky-700 text-white', hover: 'hover:ring-sky-600 dark:hover:ring-sky-400' },
  teal: { solid: 'bg-teal-700 text-white', hover: 'hover:ring-teal-600 dark:hover:ring-teal-400' },
  emerald: { solid: 'bg-emerald-700 text-white', hover: 'hover:ring-emerald-600 dark:hover:ring-emerald-400' },
  orange: { solid: 'bg-orange-700 text-white', hover: 'hover:ring-orange-600 dark:hover:ring-orange-400' },
  rose: { solid: 'bg-rose-600 text-white', hover: 'hover:ring-rose-600 dark:hover:ring-rose-400' },
  pink: { solid: 'bg-pink-600 text-white', hover: 'hover:ring-pink-600 dark:hover:ring-pink-400' },
  violet: { solid: 'bg-violet-600 text-white', hover: 'hover:ring-violet-600 dark:hover:ring-violet-400' },
} as const;

export type Tone = keyof typeof TONES;

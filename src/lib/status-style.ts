import type { Tone } from '@shared/pipeline';

/** Classes en toutes lettres, pour que Tailwind les détecte. */
const DOTS: Readonly<Record<Tone, string>> = {
  fuchsia: 'bg-fuchsia-500',
  sky: 'bg-sky-500',
  blue: 'bg-blue-500',
  indigo: 'bg-indigo-500',
  amber: 'bg-amber-500',
  violet: 'bg-violet-500',
  teal: 'bg-teal-500',
  emerald: 'bg-emerald-500',
  rose: 'bg-rose-500',
  orange: 'bg-orange-500',
  lime: 'bg-lime-500',
  zinc: 'bg-zinc-400',
};

export function toneDot(tone: Tone): string {
  return DOTS[tone];
}

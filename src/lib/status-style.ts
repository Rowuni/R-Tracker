import type { Tone } from '@shared/pipeline';

interface ToneStyle {
  badge: string;
  dot: string;
  column: string;
}

/** Classes Tailwind écrites en toutes lettres pour être détectées par le compilateur. */
const TONES: Readonly<Record<Tone, ToneStyle>> = {
  fuchsia: {
    badge: 'bg-fuchsia-500/10 text-fuchsia-700 ring-fuchsia-500/25 dark:text-fuchsia-300',
    dot: 'bg-fuchsia-500',
    column: 'border-t-fuchsia-500',
  },
  sky: {
    badge: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
    dot: 'bg-sky-500',
    column: 'border-t-sky-500',
  },
  blue: {
    badge: 'bg-blue-500/10 text-blue-700 ring-blue-500/25 dark:text-blue-300',
    dot: 'bg-blue-500',
    column: 'border-t-blue-500',
  },
  indigo: {
    badge: 'bg-indigo-500/10 text-indigo-700 ring-indigo-500/25 dark:text-indigo-300',
    dot: 'bg-indigo-500',
    column: 'border-t-indigo-500',
  },
  amber: {
    badge: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300',
    dot: 'bg-amber-500',
    column: 'border-t-amber-500',
  },
  violet: {
    badge: 'bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300',
    dot: 'bg-violet-500',
    column: 'border-t-violet-500',
  },
  teal: {
    badge: 'bg-teal-500/10 text-teal-700 ring-teal-500/25 dark:text-teal-300',
    dot: 'bg-teal-500',
    column: 'border-t-teal-500',
  },
  emerald: {
    badge: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    column: 'border-t-emerald-500',
  },
  rose: {
    badge: 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300',
    dot: 'bg-rose-500',
    column: 'border-t-rose-500',
  },
  orange: {
    badge: 'bg-orange-500/10 text-orange-700 ring-orange-500/25 dark:text-orange-300',
    dot: 'bg-orange-500',
    column: 'border-t-orange-500',
  },
  lime: {
    badge: 'bg-lime-500/10 text-lime-700 ring-lime-500/25 dark:text-lime-300',
    dot: 'bg-lime-500',
    column: 'border-t-lime-500',
  },
  zinc: {
    badge: 'bg-zinc-500/10 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
    dot: 'bg-zinc-400',
    column: 'border-t-zinc-400',
  },
};

export function toneStyle(tone: Tone): ToneStyle {
  return TONES[tone];
}

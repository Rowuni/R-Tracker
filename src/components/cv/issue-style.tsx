import { Check, CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { CvIssue, CvLevel } from '@shared/cv/review';
import { t } from '@/lib/i18n';

/** Groupes de l'analyse : les remarques par gravité, puis ce qui est déjà bien. */
export type Group = CvLevel | 'good';

interface GroupStyle {
  label: string;
  icon: LucideIcon;
  frame: string;
  head: string;
  count: string;
}

export const GROUPS: Readonly<Record<Group, GroupStyle>> = {
  danger: {
    label: t('Grave'), icon: TriangleAlert, frame: 'ring-rose-500/30', count: 'bg-rose-600 text-white',
    head: 'bg-rose-500/12 text-rose-800 hover:bg-rose-500/18 dark:text-rose-200',
  },
  warning: {
    label: t('À revoir'), icon: CircleAlert, frame: 'ring-amber-500/35', count: 'bg-amber-300 text-amber-950',
    head: 'bg-amber-500/12 text-amber-900 hover:bg-amber-500/18 dark:text-amber-200',
  },
  tip: {
    label: t('Détails'), icon: Info, frame: 'ring-sky-500/30', count: 'bg-sky-200 text-sky-950 dark:bg-sky-300',
    head: 'bg-sky-500/12 text-sky-900 hover:bg-sky-500/18 dark:text-sky-200',
  },
  good: {
    label: t('Bien'), icon: Check, frame: 'ring-emerald-500/30', count: 'bg-emerald-200 text-emerald-950 dark:bg-emerald-300',
    head: 'bg-emerald-500/12 text-emerald-900 hover:bg-emerald-500/18 dark:text-emerald-200',
  },
};

export const HIGHLIGHTS: Readonly<Record<CvLevel, string>> = {
  danger: 'bg-rose-200 text-rose-950 dark:bg-rose-300',
  warning: 'bg-amber-200 text-amber-950 dark:bg-amber-300',
  tip: 'bg-sky-200 text-sky-950 dark:bg-sky-300',
};

/** Sur l'image du CV, claire ou sombre selon le CV, jamais selon le thème. */
export const OVERLAYS: Readonly<Record<CvLevel, { rest: string; open: string }>> = {
  danger: { rest: 'bg-rose-500/25 hover:bg-rose-500/40', open: 'bg-rose-500/30 ring-2 ring-rose-600' },
  warning: { rest: 'bg-amber-400/30 hover:bg-amber-400/50', open: 'bg-amber-400/35 ring-2 ring-amber-600' },
  tip: { rest: 'bg-sky-400/25 hover:bg-sky-400/40', open: 'bg-sky-400/30 ring-2 ring-sky-600' },
};

/** Lignes concernées : trois mots d'une même ligne sont un seul passage à montrer. */
export const linesOf = ({ marks }: CvIssue): number[] => [...new Set(marks.map(({ line }) => line))];

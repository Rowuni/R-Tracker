import { LOCALE } from '@/lib/i18n';
import type { Application } from '@shared/schema';
import { type PhaseGroup, type Pipeline } from '@shared/pipeline';
import { normalizeText } from '@shared/text';
import { GROUP_LABELS } from '@/lib/labels';

/** 'all', un groupe de phases, ou l'identifiant d'une colonne. */
export type StatusFilter = string;

function isGroup(value: string): value is PhaseGroup {
  return Object.hasOwn(GROUP_LABELS, value);
}

export interface Filters {
  query: string;
  status: StatusFilter;
  source: string;
  tag: string;
}

export const EMPTY_FILTERS: Readonly<Filters> = { query: '', status: 'all', source: '', tag: '' };

function matchesStatus(app: Application, filter: StatusFilter, pipeline: Pipeline): boolean {
  if (filter === 'all') return true;
  return isGroup(filter) ? pipeline.groupOf(app.status) === filter : app.status === filter;
}

const searchTexts = new WeakMap<Application, string>();

function searchText(app: Application): string {
  let text = searchTexts.get(app);
  if (text === undefined) {
    text = normalizeText([app.company, app.position, app.location, app.source, app.contactName, app.notes, ...app.tags].join(' '));
    searchTexts.set(app, text);
  }
  return text;
}

export function filterApplications(apps: readonly Application[], filters: Filters, pipeline: Pipeline): Application[] {
  const words = normalizeText(filters.query).split(' ').filter(Boolean);
  return apps.filter(
    (app) =>
      matchesStatus(app, filters.status, pipeline) &&
      (filters.source === '' || app.source === filters.source) &&
      (filters.tag === '' || app.tags.includes(filters.tag)) &&
      (words.length === 0 || words.every((word) => searchText(app).includes(word))),
  );
}

const SORT_KEYS = ['company', 'status', 'appliedAt', 'nextActionAt', 'interest', 'updatedAt'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface SortState {
  key: SortKey;
  dir: 'asc' | 'desc';
}

export const DEFAULT_SORT: SortState = { key: 'updatedAt', dir: 'desc' };

/** Tri dans l'adresse : « company », ou « -company » en sens inverse. Rien pour le tri par défaut. */
export function formatSort({ key, dir }: SortState): string | null {
  if (key === DEFAULT_SORT.key && dir === DEFAULT_SORT.dir) return null;
  return dir === 'desc' ? `-${key}` : key;
}

export function parseSort(raw: string | null): SortState {
  const desc = raw?.startsWith('-') ?? false;
  const key = SORT_KEYS.find((k) => k === (desc ? raw?.slice(1) : raw));
  return key ? { key, dir: desc ? 'desc' : 'asc' } : DEFAULT_SORT;
}

function compareNullable(a: string | null, b: string | null, dir: number): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a.localeCompare(b) * dir;
}

/** Réutilisés : localeCompare en recrée un à chaque appel. */
const companyOrder = new Intl.Collator(LOCALE, { sensitivity: 'base' });
const valueOrder = new Intl.Collator(LOCALE);

export function sortApplications(apps: readonly Application[], sort: SortState, pipeline: Pipeline): Application[] {
  const dir = sort.dir === 'asc' ? 1 : -1;
  const compare = (a: Application, b: Application): number => {
    switch (sort.key) {
      case 'company':
        return companyOrder.compare(a.company, b.company) * dir;
      case 'status':
        return (pipeline.rank(a.status) - pipeline.rank(b.status)) * dir;
      case 'interest':
        return (a.interest - b.interest) * dir;
      case 'appliedAt':
      case 'nextActionAt':
        return compareNullable(a[sort.key], b[sort.key], dir);
      case 'updatedAt':
        return a.updatedAt.localeCompare(b.updatedAt) * dir;
    }
  };
  return [...apps].sort((a, b) => compare(a, b) || b.updatedAt.localeCompare(a.updatedAt));
}

export type ColumnSort = 'updated' | 'interestDesc' | 'interestAsc';

const COLUMN_SORT_STATES: Record<ColumnSort, SortState> = {
  updated: { key: 'updatedAt', dir: 'desc' },
  interestDesc: { key: 'interest', dir: 'desc' },
  interestAsc: { key: 'interest', dir: 'asc' },
};

const NEXT_COLUMN_SORT: Record<ColumnSort, ColumnSort> = {
  updated: 'interestDesc',
  interestDesc: 'interestAsc',
  interestAsc: 'updated',
};

export function nextColumnSort(current: ColumnSort): ColumnSort {
  return NEXT_COLUMN_SORT[current];
}

export function sortColumn(apps: readonly Application[], sort: ColumnSort, pipeline: Pipeline): Application[] {
  return sortApplications(apps, COLUMN_SORT_STATES[sort], pipeline);
}

export function nextSort(current: SortState, key: SortKey): SortState {
  if (current.key !== key) return { key, dir: key === 'company' || key === 'status' ? 'asc' : 'desc' };
  return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
}

export function distinctValues(apps: readonly Application[], pick: (app: Application) => readonly string[]): string[] {
  const values = new Set<string>();
  for (const app of apps) for (const v of pick(app)) if (v.trim()) values.add(v);
  return [...values].sort(valueOrder.compare);
}

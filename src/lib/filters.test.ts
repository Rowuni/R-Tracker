import { describe, expect, it } from 'vitest';
import { PIPELINE, makeApp } from '../../test/fixtures';
import {
  EMPTY_FILTERS,
  DEFAULT_SORT,
  distinctValues,
  filterApplications,
  formatSort,
  nextColumnSort,
  nextSort,
  parseSort,
  sortApplications,
  sortColumn,
} from './filters';

const apps = [
  makeApp({ company: 'Zeta', status: 'applied', source: 'LinkedIn', tags: ['data'], appliedAt: '2026-10-01', interest: 2, updatedAt: '2026-10-03' }),
  makeApp({ company: 'alpha', status: 'idea', source: 'Indeed', tags: ['web'], appliedAt: null, interest: 5, updatedAt: '2026-10-02' }),
  makeApp({ company: 'Émile', status: 'rejected', source: 'LinkedIn', tags: ['data', 'ia'], appliedAt: '2026-09-15', interest: 3, updatedAt: '2026-10-01', notes: 'super équipe' }),
];

describe('filterApplications', () => {
  it('filtre par groupe ou statut précis', () => {
    expect(filterApplications(apps, { ...EMPTY_FILTERS, status: 'active' }, PIPELINE).map((a) => a.company)).toEqual(['Zeta']);
    expect(filterApplications(apps, { ...EMPTY_FILTERS, status: 'rejected' }, PIPELINE).map((a) => a.company)).toEqual(['Émile']);
    expect(filterApplications(apps, EMPTY_FILTERS, PIPELINE)).toHaveLength(3);
  });

  it('filtre par source, tag et recherche plein texte (notes incluses, sans accents)', () => {
    expect(filterApplications(apps, { ...EMPTY_FILTERS, source: 'LinkedIn', tag: 'ia' }, PIPELINE)).toHaveLength(1);
    expect(filterApplications(apps, { ...EMPTY_FILTERS, query: 'equipe' }, PIPELINE).map((a) => a.company)).toEqual(['Émile']);
  });
});

describe('sortApplications', () => {
  it('trie par entreprise sans tenir compte de la casse ni des accents', () => {
    expect(sortApplications(apps, { key: 'company', dir: 'asc' }, PIPELINE).map((a) => a.company)).toEqual(['alpha', 'Émile', 'Zeta']);
  });

  it('garde les dates vides en fin de liste dans les deux sens', () => {
    expect(sortApplications(apps, { key: 'appliedAt', dir: 'desc' }, PIPELINE).map((a) => a.company)).toEqual(['Zeta', 'Émile', 'alpha']);
    expect(sortApplications(apps, { key: 'appliedAt', dir: 'asc' }, PIPELINE).map((a) => a.company)).toEqual(['Émile', 'Zeta', 'alpha']);
  });

  it('trie par statut, intérêt et date de mise à jour', () => {
    expect(sortApplications(apps, { key: 'status', dir: 'asc' }, PIPELINE)[0].company).toBe('alpha');
    expect(sortApplications(apps, { key: 'interest', dir: 'desc' }, PIPELINE)[0].company).toBe('alpha');
    expect(sortApplications(apps, { key: 'updatedAt', dir: 'desc' }, PIPELINE)[0].company).toBe('Zeta');
    expect(sortApplications(apps, { key: 'nextActionAt', dir: 'asc' }, PIPELINE)).toHaveLength(3);
  });

  it('ne modifie pas le tableau original', () => {
    const copy = [...apps];
    sortApplications(apps, { key: 'company', dir: 'desc' }, PIPELINE);
    expect(apps).toEqual(copy);
  });
});

describe('tri d’une colonne du pipeline', () => {
  const column = [
    makeApp({ company: 'A', interest: 3, updatedAt: '2026-10-01' }),
    makeApp({ company: 'B', interest: 4.5, updatedAt: '2026-10-02' }),
    makeApp({ company: 'C', interest: 3, updatedAt: '2026-10-03' }),
    makeApp({ company: 'D', interest: 1, updatedAt: '2026-10-04' }),
  ];

  it('enchaîne : plus récent → meilleure note → moins bonne note → plus récent', () => {
    expect(nextColumnSort('updated')).toBe('interestDesc');
    expect(nextColumnSort('interestDesc')).toBe('interestAsc');
    expect(nextColumnSort('interestAsc')).toBe('updated');
  });

  it('trie par mise à jour par défaut', () => {
    expect(sortColumn(column, 'updated', PIPELINE).map((a) => a.company)).toEqual(['D', 'C', 'B', 'A']);
  });

  it('trie par note décroissante (demi-étoiles comprises), à égalité le plus récent d’abord', () => {
    expect(sortColumn(column, 'interestDesc', PIPELINE).map((a) => a.company)).toEqual(['B', 'C', 'A', 'D']);
  });

  it('trie par note croissante, à égalité le plus récent d’abord', () => {
    expect(sortColumn(column, 'interestAsc', PIPELINE).map((a) => a.company)).toEqual(['D', 'C', 'A', 'B']);
  });
});

describe('utilitaires', () => {
  it('alterne le sens du tri et choisit un sens par défaut', () => {
    expect(nextSort({ key: 'company', dir: 'asc' }, 'company')).toEqual({ key: 'company', dir: 'desc' });
    expect(nextSort({ key: 'company', dir: 'asc' }, 'interest')).toEqual({ key: 'interest', dir: 'desc' });
    expect(nextSort({ key: 'interest', dir: 'desc' }, 'status')).toEqual({ key: 'status', dir: 'asc' });
  });

  it('liste les valeurs distinctes triées', () => {
    expect(distinctValues(apps, (a) => a.tags)).toEqual(['data', 'ia', 'web']);
    expect(distinctValues(apps, (a) => [a.source])).toEqual(['Indeed', 'LinkedIn']);
  });
});

describe('tri gardé dans l’adresse', () => {
  it('se relit tel qu’il a été écrit, dans les deux sens', () => {
    for (const sort of [{ key: 'company', dir: 'asc' }, { key: 'interest', dir: 'desc' }] as const) expect(parseSort(formatSort(sort))).toEqual(sort);
    expect(formatSort({ key: 'interest', dir: 'desc' })).toBe('-interest');
  });

  it('n’écrit rien pour le tri par défaut, et y revient si l’adresse est fausse', () => {
    expect(formatSort(DEFAULT_SORT)).toBeNull();
    for (const raw of [null, '', '-', 'inconnu', 'constructor', '--company']) expect(parseSort(raw)).toEqual(DEFAULT_SORT);
  });
});

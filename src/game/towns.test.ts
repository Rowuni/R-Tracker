import { describe, expect, it } from 'vitest';
import { findTown } from './towns';

const found = (text: string) => {
  const town = findTown(text);
  return town && `${town.name} ${town.code} ${town.county}`;
};

describe('communes des sites d’offres', () => {
  it('retrouve une ville comme on l’écrit dans son profil', () => {
    for (const text of ['Lille', ' lille ', '59000 Lille', 'Lille (59)', 'Lille, France', 'Lille et alentours']) expect([text, found(text)]).toEqual([text, 'Lille 59350 Nord']);
    expect(found('Lyon 3e')).toBe('Lyon 69123 Rhône');
    expect(found('St-Etienne')).toBe('Saint-Étienne 42218 Loire');
  });

  it('départage deux villes du même nom par leur département', () => {
    expect(found('Saint-Denis')).toBe('Saint-Denis 93066 Seine-Saint-Denis');
    expect(found('Saint-Denis (974)')).toBe('Saint-Denis 97411 La Réunion');
    expect(found('97400 Saint-Denis')).toBe('Saint-Denis 97411 La Réunion');
  });

  it('ne devine pas un lieu inconnu', () => {
    for (const text of ['', 'Télétravail', 'Île-de-France', '75']) expect(findTown(text)).toBeNull();
  });
});

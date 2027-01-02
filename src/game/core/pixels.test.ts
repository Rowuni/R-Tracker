import { describe, expect, it } from 'vitest';
import { ICONS, LINE_HEIGHT, canSpell, fitName, iconCells, iconModel, measure, spell, splitName, textBox, textModel, type IconId } from './bitmap';

describe('lettres en cubes', () => {
  it('écrit les accents et refuse un alphabet inconnu', () => {
    expect(canSpell('Hélio Mobilité & Cie')).toBe(true);
    expect(canSpell('株式会社')).toBe(false);
    expect(spell('É').length).toBeGreaterThan(spell('E').length);
  });

  it('ne dépasse pas la largeur annoncée', () => {
    const right = Math.max(...spell('R-Tracker City').map((c) => c.x + c.length));
    expect(right).toBeLessThanOrEqual(measure('R-Tracker City'));
    expect(measure('')).toBe(0);
  });

  it.each(['Talweg', 'Hélio Mobilité', 'Compagnie générale des transports maritimes du Nord'])('tient sur la façade : %s', (name) => {
    const { lines, voxel } = fitName(name, 6);
    expect(textBox(lines).width * voxel).toBeLessThanOrEqual(6);
    expect(textBox(lines).height * voxel).toBeLessThanOrEqual(1.15);
  });

  it('abrège un nom trop long à la fin seulement, sans petit mot qui traîne', () => {
    expect(fitName('Compagnie générale des transports maritimes et fluviaux du Grand Nord', 7).lines).toEqual(['Compagnie générale', 'des transports…']);
    const [word, ...others] = fitName('Anticonstitutionnellement', 3).lines;
    expect(others).toEqual([]);
    expect(word).toMatch(/^Anticon.*…$/);
  });

  it('coupe un nom entre deux mots', () => {
    expect(splitName('Hélio Mobilité').join(' ')).toBe('Hélio Mobilité');
  });

  it('centre le texte et empile les lignes', () => {
    const model = textModel(['AB', 'CD'], 0.1, 0xffffff);
    const left = Math.min(...model.map((p) => p.at[0] - p.size[0] / 2));
    const right = Math.max(...model.map((p) => p.at[0] + p.size[0] / 2));
    expect(Math.abs(left + right)).toBeLessThanOrEqual(0.2);
    expect(textBox(['AB', 'CD']).height).toBeGreaterThan(LINE_HEIGHT * 2);
    expect(textBox(['É']).height).toBeGreaterThan(textBox(['E']).height);
  });
});

describe('icônes', () => {
  it.each(Object.keys(ICONS) as IconId[])('%s a des lignes de même longueur et des couleurs connues', (id) => {
    expect(new Set(ICONS[id].map((row) => row.length)).size).toBe(1);
    const cells = iconCells(id);
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every((c) => Number.isInteger(c.color))).toBe(true);
    expect(iconModel(id, 0.1)).toHaveLength(cells.length);
  });
});

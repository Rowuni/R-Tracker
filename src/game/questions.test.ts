import { describe, expect, it } from 'vitest';
import { QUESTIONS, SERIES, deal } from './questions';

describe('entraînement du café', () => {
  it('compte cinquante questions différentes, avec un conseil chacune', () => {
    expect(QUESTIONS).toHaveLength(50);
    expect(new Set(QUESTIONS.map((q) => q.ask)).size).toBe(50);
    expect(QUESTIONS.every((q) => q.tip.length > 20)).toBe(true);
  });

  it('pose les cinquante en cinq séries, sans répétition, puis rebat le paquet', () => {
    let left: number[] = [];
    const asked: number[] = [];
    for (let i = 0; i < 5; i++) {
      const dealt = deal(left);
      expect(dealt.series).toHaveLength(SERIES);
      asked.push(...dealt.series);
      ({ left } = dealt);
    }
    expect(new Set(asked).size).toBe(50);
    expect(left).toEqual([]);
    expect(deal(left).left).toHaveLength(40);
  });

  it('change d’ordre à chaque fois', () => {
    expect(deal([], () => 0).series).not.toEqual(deal([], () => 0.99).series);
  });
});

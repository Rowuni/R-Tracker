import { describe, expect, it } from 'vitest';
import { Pace } from './pace';

/** Joue tant de secondes à cette durée d'image, et rend la qualité qui en sort. */
function play(pace: Pace, ms: number, seconds: number): Pace['load'] {
  for (let spent = 0; spent < seconds * 1000; spent += ms) pace.add(ms);
  return pace.load;
}
/** Installée : le chargement est passé. */
const settled = (): Pace => {
  const pace = new Pace();
  play(pace, 16, 5);
  return pace;
};

describe('qualité de l’image', () => {
  it('ne juge pas les premières secondes', () => {
    const pace = new Pace();
    expect(play(pace, 60, 5)).toEqual({ ratio: 1, shadows: 1 });
    expect(play(pace, 16, 20)).toEqual({ ratio: 1, shadows: 1 });
  });

  it('pardonne un accroc de temps en temps', () => {
    const pace = settled();
    for (let i = 0; i < 1200; i++) pace.add(i % 60 === 0 ? 250 : 16);
    expect(pace.load.ratio).toBe(1);
  });

  it('allège les ombres avant la netteté, puis revient quand tout va mieux', () => {
    const pace = settled();
    expect(play(pace, 30, 5)).toEqual({ ratio: 1, shadows: 2 });
    expect(play(pace, 30, 4).ratio).toBe(0.9);
    expect(play(pace, 16, 40)).toEqual({ ratio: 1, shadows: 1 });
  });

  it('attend plus longtemps après chaque rechute', () => {
    const pace = settled();
    const back = (): number => {
      play(pace, 30, 5);
      for (let seconds = 1; ; seconds++) if (play(pace, 16, 1).shadows === 1) return seconds;
    };
    const first = back();
    expect(back()).toBeGreaterThan(first * 1.6);
  });

  it('rend sa netteté à l’image si l’alléger ne sert à rien', () => {
    const pace = settled();
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) seen.add(play(pace, 33.4, 1).ratio);
    expect(Math.min(...seen)).toBe(0.75);
    expect(pace.load).toEqual({ ratio: 1, shadows: 1 });
  });

  it('obéit au choix du joueur', () => {
    const pace = settled();
    pace.choose('smooth');
    expect(play(pace, 16, 20).ratio).toBe(0.75);
    pace.choose('sharp');
    expect(play(pace, 60, 20)).toEqual({ ratio: 1, shadows: 1 });
  });
});

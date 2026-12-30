import type { Song } from './song';
import { AM7, AM9, BBMAJ7, C, C7, CMAJ7, DM7, EM7, F, FMAJ7, G, GM7, ON_C, ON_F, above, bars, drift, drops, song, spread, track } from './score';
import { CITY_SONG } from './tune';

/** La mélodie grimpe, les oiseaux répondent. */
function morning(): Song {
  const chords = [C, EM7, F, G, AM7, EM7, F, G, C, AM7, F, G, EM7, AM7, DM7, G];
  // Toutes les huit mesures, une ritournelle que l'on reconnaît.
  const tune = [[0, 74], [1, 79], [2, 83], [4, 86], [6, 83]];
  const calls = [[[2.5, 0.12]], [[5, 0.3], [5.4, 0.3], [6.5, 0.18]]];
  return song('La ville, le matin', 92, chords, [
    track('Accords', 'sine', {}, spread(chords, 48, 0.5, 7.4, 0.3)),
    track('Mélodie', 'triangle', { attack: 0.012, echo: 0.12 }, drift(chords, ON_C, [[64, 74], [67, 76], [69, 79], [71, 81], [69, 79], [71, 81], [72, 84], [74, 86]], { length: 2, volume: 0.27, chance: 0.68 })),
    track('Rosée', 'sine', { attack: 0.006, echo: 0.3, pan: 0.3 }, drops(chords, ON_C, [79, 91], { length: 1.1, volume: 0.11, chance: 0.24 })),
    track('Réveil', 'triangle', { attack: 0.006, filter: 3200, echo: 0.2, pan: -0.25 }, bars(chords.length, (bar) => (bar % 8 === 3 ? tune.map(([at, pitch]) => ({ at, pitch, length: 1.6, volume: 0.135 })) : []))),
    track('Oiseaux', 'sine', { attack: 0.01, slide: 1.35, vibrato: 40, echo: 0.35, pan: 0.6 }, bars(chords.length, (bar) => calls[bar % 2].map(([at, chance]) => ({ at, pitch: 103, among: [105, 108], length: 0.32, volume: 0.03, chance })))),
  ]);
}

/** La mélodie redescend, sur une basse ronde et des grillons. */
function evening(): Song {
  const chords = [FMAJ7, AM7, BBMAJ7, C7, DM7, AM7, GM7, C7, FMAJ7, DM7, BBMAJ7, AM7, GM7, DM7, GM7, C7];
  return song('La ville, en soirée', 72, chords, [
    track('Accords', 'sine', { attack: 0.03, vibrato: 5 }, spread(chords, 41, 0.12, 7.5, 0.19)),
    track('Mélodie', 'triangle', { attack: 0.03, sustain: 0.25, filter: 1700, vibrato: 7, echo: 0.22 }, drift(chords, ON_F, [[69, 81], [67, 79], [65, 77], [64, 76], [65, 77], [64, 74], [62, 74], [60, 72]], { length: 2.6, volume: 0.25, chance: 0.56 })),
    track('Basse ronde', 'triangle', { attack: 0.02, sustain: 0.3, filter: 380 }, bars(chords.length, (bar) => {
      const pitch = above(chords[bar][0], 36);
      return [{ at: 0, pitch, length: 3.4, volume: 0.17 }, { at: 5, pitch: pitch + 7, length: 2.4, volume: 0.12, chance: 0.6 }];
    })),
    track('Lampadaires', 'sine', { attack: 0.008, echo: 0.4, pan: 0.3 }, drops(chords, ON_F, [77, 88], { length: 1.4, volume: 0.1, chance: 0.17 })),
    track('Grillons', 'sine', { attack: 0.01, vibrato: 60, pan: -0.65 }, bars(chords.length, (bar) => (bar % 4 < 2 ? [1, 1.3, 1.6, 5, 5.3, 5.6] : []).map((at) => ({ at, pitch: 107, length: 0.22, volume: 0.018, chance: 0.75 })))),
  ]);
}

/** Presque rien : quelques notes en écho, et une chouette au loin. */
function night(): Song {
  const chords = [AM9, FMAJ7, CMAJ7, EM7, AM9, DM7, FMAJ7, EM7, FMAJ7, CMAJ7, DM7, AM9, FMAJ7, DM7, EM7, EM7];
  const hoots = [[4, 0.9, 0.05], [5.4, 0.5, 0.04], [6, 1.6, 0.05]];
  return song('La ville, la nuit', 58, chords, [
    track('Accords', 'sine', { attack: 0.5, sustain: 0.55, vibrato: 4 }, spread(chords, 45, 0.25, 8.4, 0.1)),
    track('Mélodie', 'triangle', { attack: 0.05, filter: 1300, echo: 0.45 }, drift(chords, ON_C, [[64, 76], [64, 76], [67, 79], [64, 76]], { length: 3.2, volume: 0.22, chance: 0.36 })),
    track('Étoiles', 'sine', { attack: 0.005, echo: 0.6, pan: 0.45 }, drops(chords, ON_C, [84, 96], { length: 1.8, volume: 0.075, chance: 0.15 })),
    track('Souffle grave', 'sine', { attack: 0.8, sustain: 0.7 }, bars(chords.length, (bar) => [{ at: 0, pitch: above(chords[bar][0], 33), length: 7.8, volume: 0.07 }])),
    track('Chouette', 'sine', { attack: 0.09, sustain: 0.5, slide: 0.94, filter: 900, echo: 0.5, pan: -0.55 }, bars(chords.length, (bar) => (bar % 8 === 5 ? hoots.map(([at, length, volume]) => ({ at, pitch: 69, length, volume })) : []))),
  ]);
}

export const PERIODS = ['morning', 'afternoon', 'evening', 'night'] as const;
export type Period = (typeof PERIODS)[number];

/** La musique de chaque moment de la journée. */
export const CITY_SONGS: Readonly<Record<Period, Song>> = { morning: morning(), afternoon: CITY_SONG, evening: evening(), night: night() };

/** Moment de la journée à cette heure, de 0 à 23. */
export const periodAt = (hour: number): Period => (hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening');

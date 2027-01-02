import { PLAIN, type Note, type Song } from './song';

/** Gamme pentatonique : deux notes au hasard sonnent toujours bien ensemble. */
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79];
const CHORDS = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]];
/** Croches par mesure. */
const BAR = 8;
const LENGTH = CHORDS.length * BAR;

const every = (steps: number, make: (at: number) => Omit<Note, 'at'>): Note[] => Array.from({ length: LENGTH / steps }, (_, i) => ({ at: i * steps, ...make(i * steps) }));

/** La musique de la ville, l'après-midi : une grille d'accords calme, et des notes tirées au sort à chaque passage. */
export const CITY_SONG: Song = {
  format: 'r-tracker-song', version: 1, name: 'R-Tracker City', bpm: 60 / 0.72, division: 2, length: LENGTH,
  tracks: [
    // Trois notes à peine décalées, comme un accord que l'on égrène.
    { ...PLAIN, name: 'Accords', sound: 'sine', notes: CHORDS.flatMap((chord, bar) => chord.map((pitch, i) => ({ at: bar * BAR + i * 0.083, pitch, length: 7.2, volume: 0.32 }))) },
    { ...PLAIN, name: 'Mélodie', sound: 'triangle', notes: every(2, () => ({ pitch: SCALE[0], among: SCALE.slice(1), length: 1.94, volume: 0.26, chance: 0.62 })) },
    { ...PLAIN, name: 'Gouttes', sound: 'sine', notes: every(1, (at) => ({ pitch: SCALE[4], among: SCALE.slice(5), length: 1.11, volume: 0.14, chance: at % 2 === 0 ? 0.07 : 0.18 })) },
  ],
};

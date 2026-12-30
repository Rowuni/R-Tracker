import { PLAIN, type Note, type Song, type Track } from './song';

/** De quoi écrire un morceau à la main : accords, thèmes notés en lettres, et notes tirées au sort. */

/** Croches par mesure. */
export const BAR = 8;
/** Notes sans leur octave, de 0 (do) à 11 (si). */
export type Scale = readonly number[];
/** Un accord : sa fondamentale, puis ses intervalles. */
export type Chord = readonly [root: number, tones: Scale];
export type Range = readonly [low: number, high: number];
export type Touch = Pick<Note, 'length' | 'volume'> & { chance: number };

export const [MAJOR, MINOR7, MAJOR7, SEVENTH, MINOR9]: readonly Scale[] = [[0, 4, 7], [0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 10], [0, 3, 7, 14]];
export const [C, G]: readonly Chord[] = [[0, MAJOR], [7, MAJOR]];
export const [F, DM7, EM7, GM7, AM7]: readonly Chord[] = [[5, MAJOR], [2, MINOR7], [4, MINOR7], [7, MINOR7], [9, MINOR7]];
export const [CMAJ7, FMAJ7, BBMAJ7, C7, AM9]: readonly Chord[] = [[0, MAJOR7], [5, MAJOR7], [10, MAJOR7], [0, SEVENTH], [9, MINOR9]];
/** Gammes de cinq notes : tirées au hasard, elles sonnent toujours bien ensemble. */
export const [ON_C, ON_F]: readonly Scale[] = [[0, 2, 4, 7, 9], [5, 7, 9, 0, 2]];

const round = (value: number): number => Math.round(value * 1000) / 1000;
export const above = (pitch: number, low: number): number => pitch + 12 * Math.ceil((low - pitch) / 12);
/** Des notes, mesure par mesure ; `size` : croches par mesure, 6 pour une valse. */
export const bars = (count: number, make: (bar: number) => readonly Note[], size = BAR): Note[] => Array.from({ length: count }, (_, bar) => make(bar).map((note) => ({ ...note, at: note.at + bar * size }))).flat();

/** Une note tirée au sort entre deux hauteurs, sans celles qui frottent l'accord ; `strict` : dans l'accord seulement. */
function drawn(at: number, scale: Scale, [root, tones]: Chord, [low, high]: Range, strict: boolean, touch: Touch): Note {
  const inside = tones.map((tone) => (root + tone) % 12);
  const [pitch, ...among] = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((p) => (strict ? inside.includes(p % 12) : scale.includes(p % 12) && !inside.includes((p + 11) % 12)));
  return { at, pitch, among, ...touch };
}

/** La mélodie flottante : une note possible par temps, posée sur l'accord aux temps forts. `path` : le registre de chaque mesure. */
export const drift = (chords: readonly Chord[], scale: Scale, path: readonly Range[], { length, volume, chance }: Touch): Note[] =>
  bars(chords.length, (bar) => [0, 2, 4, 6].map((at) => drawn(at, scale, chords[bar], path[bar % path.length], at % 4 === 0, at === 0 ? { length, volume: volume * 1.1, chance: chance * 1.25 } : { length, volume, chance })));

/** Des gouttes de lumière, très haut, surtout à contretemps. */
export const drops = (chords: readonly Chord[], scale: Scale, range: Range, { length, volume, chance }: Touch): Note[] =>
  bars(chords.length, (bar) => Array.from({ length: BAR }, (_, at) => drawn(at, scale, chords[bar], range, false, { length, volume, chance: at % 2 ? chance : chance * 0.4 })));

/** Un accord égrené, plus ou moins vite, au-dessus de sa basse. */
export const spread = (chords: readonly Chord[], low: number, gap: number, length: number, volume: number): Note[] =>
  bars(chords.length, (bar) => {
    const [root, tones] = chords[bar];
    const upper = tones.map((tone) => above((root + tone) % 12, low + 9)).filter((pitch) => pitch % 12 !== root).sort((a, b) => a - b);
    return [above(root, low), ...upper].map((pitch, i) => ({ at: i * gap, pitch, length: length - i * gap, volume: i ? volume * 0.85 : volume }));
  });

export type Line = Partial<Omit<Track, 'name' | 'sound' | 'notes'>>;
export const track = (name: string, sound: Track['sound'], line: Line, notes: readonly Note[]): Track => ({
  ...PLAIN, name, sound, ...line, notes: notes.map((note) => ({ ...note, at: round(note.at), length: round(note.length), volume: round(note.volume) })).sort((a, b) => a.at - b.at || a.pitch - b.pitch),
});
export const song = (name: string, bpm: number, chords: readonly Chord[], tracks: readonly Track[], size = BAR): Song => ({ format: 'r-tracker-song', version: 1, name, bpm, division: 2, length: chords.length * size, tracks });

const LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** « F#5 » : 78. */
export function midi(name: string): number {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`Note illisible : ${name}`);
  return 12 * (Number(octave) + 1) + LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
}

/** Un thème, une mesure par texte : « E5/3 G5/3 -/2 », note puis durée en croches ; « - » est un silence. */
export const theme = (lines: readonly string[], volume: number, { size = BAR, legato = 1, from = 0 } = {}): Note[] => lines.flatMap((line, bar) => {
  let at = 0;
  const notes = line.split(' ').flatMap((token): Note[] => {
    const [name, steps] = token.split('/');
    const start = at;
    at += Number(steps);
    // Le premier temps appuie, les contretemps s'allègent : la ligne respire.
    return name === '-' ? [] : [{ at: (from + bar) * size + start, pitch: midi(name), length: Number(steps) * legato, volume: volume * (start === 0 ? 1.12 : start % 2 === 0 ? 1 : 0.84) }];
  });
  if (at !== size) throw new Error(`Mesure ${bar + 1} : ${at} croches au lieu de ${size}`);
  return notes;
});

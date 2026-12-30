import type { ServiceId } from '../models/buildings';
import type { Note, Song } from './song';
import { AM7, C, CMAJ7, DM7, EM7, F, FMAJ7, G, MAJOR, ON_C, ON_F, SEVENTH, above, bars, drift, drops, song, theme, track, type Chord, type Scale } from './score';

/** La musique de chaque lieu public : un thème que l'on reconnaît, puis des notes tirées au sort pour qu'il ne lasse pas. */

const MINOR: Scale = [0, 3, 7];
const [AM, BM, DM, EM, FSM, GM]: readonly Chord[] = [[9, MINOR], [11, MINOR], [2, MINOR], [4, MINOR], [6, MINOR], [7, MINOR]];
const [A, BB, D]: readonly Chord[] = [[9, MAJOR], [10, MAJOR], [2, MAJOR]];
const [E7, G7]: readonly Chord[] = [[4, SEVENTH], [7, SEVENTH]];
/** Gamme de ré, cinq notes ; puis celle de sol, pour l'atelier. */
const [ON_D, ON_G]: readonly Scale[] = [[2, 4, 6, 9, 11], [7, 9, 11, 2, 4]];
/** Croches d'une mesure de valse. */
const WALTZ = 6;
const [KICK, SNARE, , HAT, TOM] = [0, 1, 2, 3, 4];

/** Notes d'un accord sans sa basse, serrées au-dessus de `low`. */
const voicing = ([root, tones]: Chord, low: number): number[] => tones.map((tone) => above((root + tone) % 12, low)).sort((a, b) => a - b);
/** L'accompagnement d'une valse : la basse, puis deux accords légers. */
const waltz = (chords: readonly Chord[], low: number, volume: number): Note[] => bars(chords.length, (bar) => [2, 4].flatMap((at) => voicing(chords[bar], low).map((pitch) => ({ at, pitch, length: 1.5, volume }))), WALTZ);
const ground = (chords: readonly Chord[], low: number, size: number, length: number, volume: number): Note[] => bars(chords.length, (bar) => [{ at: 0, pitch: above(chords[bar][0], low), length, volume }], size);
/** Un accord joué note à note, dans l'ordre donné. */
const arpeggio = (chords: readonly Chord[], low: number, order: readonly number[], length: number, volume: number): Note[] => bars(chords.length, (bar) => {
  const tones = voicing(chords[bar], low);
  return order.map((step, at) => ({ at, pitch: tones[step % tones.length] + 12 * Math.floor(step / tones.length), length, volume: at % 4 === 0 ? volume * 1.2 : volume }));
});
const beat = (count: number, hits: readonly (readonly [drum: number, at: number, volume: number, chance?: number])[]): Note[] => bars(count, () => hits.map(([pitch, at, volume, chance]) => ({ at, pitch, length: 0.5, volume, ...(chance !== undefined && { chance }) })));
/** Des mesures, à partir de celle-ci. */
const later = (notes: readonly Note[], bar: number, size: number): Note[] => notes.map((note) => ({ ...note, at: note.at + bar * size }));

/** Une berceuse de boîte à musique, et l'horloge du salon. */
function home(): Song {
  const verse = [F, AM, BB, F, DM, AM, BB, C, F, AM, BB, F, GM, C, F, F];
  const chords = [...verse, ...verse];
  const tune = ['A4/2 C5/2 F5/2', 'E5/4 C5/2', 'D5/2 F5/2 D5/2', 'C5/6', 'A4/2 D5/2 F5/2', 'E5/4 C5/2', 'D5/2 C5/2 Bb4/2', 'G4/4 -/2', 'A4/2 C5/2 F5/2', 'A5/4 G5/2', 'F5/2 D5/2 F5/2', 'C5/6', 'Bb4/2 D5/2 G5/2', 'E5/4 D5/2', 'F5/6', '-/6'];
  return song('Chez moi', 88, chords, [
    track('Boîte à musique', 'sine', { attack: 0.006, echo: 0.25 }, theme(tune, 0.24, { size: WALTZ, legato: 1.3 })),
    // Au second couplet, le renard fredonne ce qui lui vient.
    track('Rêverie', 'triangle', { attack: 0.02, filter: 2200, echo: 0.2 }, later(bars(16, (bar) => drift([verse[bar]], ON_F, [[69, 81]], { length: 2.4, volume: 0.2, chance: 0.6 }).filter(({ at }) => at < WALTZ), WALTZ), 16, WALTZ)),
    track('Basse', 'triangle', { filter: 480, sustain: 0.2 }, ground(chords, 41, WALTZ, 4.5, 0.2)),
    track('Accords', 'sine', { attack: 0.03 }, waltz(chords, 57, 0.085)),
    track('Horloge', 'triangle', { attack: 0.002, filter: 2600, pan: -0.5 }, bars(chords.length, () => [0, 2, 4].map((at, i) => ({ at, pitch: i % 2 ? 91 : 96, length: 0.18, volume: 0.03 })), WALTZ)),
  ], WALTZ);
}

/** Allant et léger : on a bien fait de venir. */
function center(): Song {
  const [first, second] = [[C, G, AM, F, C, G, F, G], [AM, EM, F, C, DM, AM, F, G]];
  const chords = [...first, ...second, ...first, ...second];
  const tune = ['E5/2 G5/2 E5/1 D5/1 C5/2', 'D5/3 B4/1 G4/4', 'C5/2 E5/2 C5/1 B4/1 A4/2', 'A4/3 C5/1 F5/4', 'E5/2 G5/2 E5/1 D5/1 C5/2', 'D5/3 E5/1 D5/2 B4/2', 'C5/2 A4/2 C5/2 F5/2', 'D5/4 -/4'];
  return song('Centre d’emploi', 108, chords, [
    track('Sifflet', 'triangle', { attack: 0.012, echo: 0.12, vibrato: 5 }, [...theme(tune, 0.2), ...theme(tune, 0.2, { from: 16 })]),
    track('Idées', 'sine', { attack: 0.01, echo: 0.2, pan: 0.25 }, [8, 24].flatMap((bar) => later(drift(second, ON_C, [[67, 79], [69, 81]], { length: 1.8, volume: 0.21, chance: 0.62 }), bar, 8))),
    track('Marimba', 'triangle', { attack: 0.004, filter: 2400, pan: -0.2 }, arpeggio(chords, 60, [0, 2, 1, 2, 3, 2, 1, 2], 0.85, 0.085)),
    track('Basse', 'triangle', { filter: 620 }, bars(chords.length, (bar) => { const pitch = above(chords[bar][0], 40); return [{ at: 0, pitch, length: 1.8, volume: 0.22 }, { at: 3, pitch, length: 0.8, volume: 0.12 }, { at: 4, pitch: pitch + 7, length: 1.8, volume: 0.18 }]; })),
    track('Pas pressés', 'drums', {}, beat(chords.length, [[KICK, 0, 0.13], [KICK, 4, 0.1], [HAT, 2, 0.06], [HAT, 6, 0.06], [HAT, 7, 0.04, 0.5]])),
  ]);
}

/** Lente et digne, avec un clavecin et le carillon de l'horloge. */
function hall(): Song {
  const chords = [D, A, BM, FSM, G, D, EM, A, G, A, FSM, BM, G, D, A, D];
  const tune = ['F#5/4 E5/2 D5/2', 'C#5/4 E5/4', 'D5/3 C#5/1 B4/4', 'A4/6 -/2', 'B4/2 D5/2 G5/4', 'F#5/4 D5/4', 'E5/3 F#5/1 G5/2 E5/2', 'E5/4 C#5/4', 'B4/2 D5/2 G5/4', 'A5/4 E5/4', 'F#5/4 C#5/4', 'D5/6 -/2', 'G5/2 F#5/2 E5/2 D5/2', 'F#5/4 A5/4', 'E5/4 C#5/4', 'D5/8'];
  return song('Mairie', 80, chords, [
    track('Cor', 'triangle', { attack: 0.06, sustain: 0.45, filter: 1500, vibrato: 5, echo: 0.15 }, theme(tune, 0.17)),
    track('Clavecin', 'sawtooth', { attack: 0.003, filter: 2300, pan: 0.25 }, arpeggio(chords, 62, [0, 1, 2, 3, 4, 3, 2, 1], 1.1, 0.034)),
    track('Cordes', 'sine', { attack: 0.35, sustain: 0.6, vibrato: 5 }, bars(chords.length, (bar) => voicing(chords[bar], 54).map((pitch) => ({ at: 0, pitch, length: 8.2, volume: 0.06 })))),
    track('Contrebasse', 'triangle', { attack: 0.03, sustain: 0.3, filter: 420 }, ground(chords, 38, 8, 6.5, 0.2)),
    track('Carillon', 'sine', { attack: 0.004, echo: 0.45, pan: -0.35 }, bars(chords.length, (bar) => (bar % 8 === 0 ? [[0, 86], [1, 81], [2, 83], [3, 78]].map(([at, pitch]) => ({ at, pitch, length: 3, volume: 0.075 })) : [])).concat(drops(chords, ON_D, [81, 93], { length: 1.6, volume: 0.045, chance: 0.12 }))),
    track('Timbales', 'drums', {}, bars(chords.length, (bar) => (bar % 4 === 3 ? [[4, 0.05], [5, 0.06], [6, 0.08]] : bar % 4 === 0 ? [[0, 0.12]] : []).map(([at, volume]) => ({ at, pitch: TOM, length: 0.5, volume })))),
  ]);
}

/** Une valse musette, comme une tournée à bicyclette. */
function post(): Song {
  const chords = [AM, AM, E7, E7, E7, E7, AM, AM, DM, DM, AM, AM, E7, E7, AM, AM, C, C, G7, G7, G7, G7, C, C, F, F, C, C, G7, G7, C, E7];
  const tune = [
    'A4/1 C5/1 E5/4', 'D5/1 C5/1 E5/4', 'E5/2 D5/2 B4/2', 'G#4/6', 'G#4/1 B4/1 D5/4', 'C5/1 B4/1 D5/4', 'C5/2 B4/2 A4/2', 'E4/6', 'D5/1 F5/1 A5/4', 'G5/1 F5/1 D5/4', 'E5/2 C5/2 A4/2', 'C5/6', 'B4/2 C5/1 B4/1 G#4/2', 'E4/2 G#4/2 B4/2', 'A4/6', '-/6',
    'G4/1 C5/1 E5/4', 'F5/1 E5/1 C5/4', 'D5/2 B4/2 G4/2', 'B4/6', 'G4/1 B4/1 D5/4', 'E5/1 D5/1 B4/4', 'C5/2 D5/2 E5/2', 'G5/6', 'A5/2 G5/2 F5/2', 'C5/2 F5/2 A5/2', 'G5/2 E5/2 C5/2', 'E5/6', 'D5/2 E5/1 D5/1 B4/2', 'G4/2 B4/2 D5/2', 'C5/6', 'B4/2 G#4/2 E4/2',
  ];
  return song('La Poste', 132, chords, [
    track('Accordéon', 'square', { attack: 0.03, sustain: 0.55, filter: 1500, vibrato: 11 }, theme(tune, 0.075, { size: WALTZ, legato: 0.95 })),
    track('Deuxième voix', 'triangle', { attack: 0.03, sustain: 0.5, filter: 1800, vibrato: 9, pan: 0.2 }, theme(tune, 0.09, { size: WALTZ, legato: 0.95 })),
    track('Basse', 'triangle', { filter: 520 }, bars(chords.length, (bar) => [{ at: 0, pitch: above(chords[bar][0], 40) + (bar % 2 ? 7 - 12 * Number(above(chords[bar][0], 40) > 45) : 0), length: 2, volume: 0.24 }], WALTZ)),
    track('Accords', 'triangle', { attack: 0.006, filter: 1600 }, waltz(chords, 57, 0.06)),
    track('Sonnette', 'sine', { attack: 0.002, echo: 0.3, pan: 0.5 }, bars(chords.length, (bar) => (bar % 16 === 15 ? [0, 0.7].map((at) => ({ at, pitch: 96, length: 2, volume: 0.05, chance: 0.75 })) : []), WALTZ)),
    track('Pigeon', 'sine', { attack: 0.05, sustain: 0.4, slide: 0.86, filter: 900, pan: -0.5 }, bars(chords.length, (bar) => (bar % 8 === 3 ? [[2, 1.4], [4, 0.9]].map(([at, length]) => ({ at, pitch: 65, length, volume: 0.05, chance: 0.5 })) : []), WALTZ)),
  ], WALTZ);
}

/** Bossa feutrée : le chocolat refroidit doucement. */
function cafe(): Song {
  const round = [DM7, G7, CMAJ7, AM7, DM7, G7, CMAJ7, CMAJ7, FMAJ7, EM7, DM7, G7, EM7, AM7, DM7, G7];
  const chords = [...round, ...round];
  const wander = drift(chords, ON_C, [[67, 79], [69, 81], [67, 79], [64, 76]], { length: 1.7, volume: 0.2, chance: 0.56 })
    // Le refrain a sa propre phrase ; ailleurs, le vibraphone improvise un peu en avance sur le temps.
    .filter(({ at }) => ![6, 7].includes(Math.floor(at / 8) % 16)).map((note) => ({ ...note, at: note.at % 8 === 4 ? note.at - 0.5 : note.at }));
  const refrain = [0, 16].flatMap((from) => theme(['E5/1 G5/1 B5/2 A5/1 G5/3', 'E5/3 D5/1 C5/4'], 0.2, { from: from + 6 }));
  return song('Café des Entretiens', 92, chords, [
    track('Vibraphone', 'sine', { attack: 0.006, vibrato: 9, echo: 0.2 }, [...wander, ...refrain]),
    track('Piano', 'triangle', { attack: 0.008, filter: 1500, pan: -0.2 }, bars(chords.length, (bar) => [[0, 2.6, 1], [3, 1.6, 0.8], [6, 1.6, 0.7]].flatMap(([at, length, force]) => voicing(chords[bar], 57).map((pitch) => ({ at, pitch, length, volume: 0.06 * force }))))),
    track('Contrebasse', 'triangle', { attack: 0.01, filter: 480 }, bars(chords.length, (bar) => { const pitch = above(chords[bar][0], 36); return [[0, 0, 2.6, 0.26], [3, 7, 0.9, 0.17], [4, 7, 2.6, 0.22], [7, 0, 0.9, 0.15]].map(([at, up, length, volume]) => ({ at, pitch: pitch + up, length, volume })); })),
    track('Balais', 'drums', {}, beat(chords.length, [[HAT, 0, 0.035], [HAT, 1, 0.022], [HAT, 2, 0.035], [HAT, 3, 0.022], [HAT, 4, 0.035], [HAT, 5, 0.022], [HAT, 6, 0.035], [HAT, 7, 0.022], [SNARE, 3, 0.028], [SNARE, 6, 0.022, 0.6], [KICK, 0, 0.09], [KICK, 4, 0.06]])),
    track('Tasses', 'sine', { attack: 0.001, echo: 0.2, pan: 0.55 }, bars(chords.length, (bar) => (bar % 2 ? [{ at: 5.3, pitch: 100, among: [103, 105], length: 0.6, volume: 0.022, chance: 0.3 }] : []))),
  ]);
}

/** Des rouages qui tournent rond, et quelqu'un qui siffle en travaillant. */
function workshop(): Song {
  const round = [EM, C, G, D, EM, C, AM, D];
  const chords = [...round, ...round, ...round, ...round];
  const tune = ['B5/3 A5/1 G5/2 E5/2', 'G5/4 E5/4', 'D5/2 G5/2 B5/3 A5/1', 'A5/6 -/2', 'B5/3 A5/1 G5/2 E5/2', 'E5/2 G5/2 C6/4', 'B5/2 A5/2 E5/2 C5/2', 'D5/6 -/2'];
  return song('Atelier', 102, chords, [
    track('Siffleur', 'sine', { attack: 0.03, sustain: 0.4, vibrato: 14, echo: 0.18 }, [...theme(tune, 0.13, { from: 8, legato: 0.95 }), ...theme(tune, 0.13, { from: 24, legato: 0.95 })]),
    track('Étincelles', 'triangle', { attack: 0.004, echo: 0.25, pan: 0.3 }, [0, 16].flatMap((bar) => later(drift(round, ON_G, [[67, 79], [69, 81]], { length: 1.4, volume: 0.19, chance: 0.5 }), bar, 8))),
    track('Rouages', 'triangle', { attack: 0.003, filter: 1900, pan: -0.25 }, arpeggio(chords, 52, [0, 1, 2, 1, 3, 1, 2, 1], 0.7, 0.11)),
    track('Basse', 'triangle', { filter: 460 }, bars(chords.length, (bar) => { const pitch = above(chords[bar][0], 36); return [[0, 1.6, 0.25], [2.5, 0.8, 0.14], [4, 1.6, 0.2]].map(([at, length, volume]) => ({ at, pitch, length, volume })); })),
    track('Marteau', 'square', { attack: 0.001, filter: 3800, echo: 0.12, pan: 0.45 }, bars(chords.length, () => [{ at: 2, pitch: 86, length: 0.3, volume: 0.022 }, { at: 6, pitch: 83, length: 0.3, volume: 0.022 }])),
    track('Machines', 'drums', {}, beat(chords.length, [[KICK, 0, 0.13], [KICK, 4, 0.1], [TOM, 3, 0.05], [HAT, 1, 0.04], [HAT, 2.5, 0.05], [HAT, 5, 0.04], [HAT, 6.5, 0.05], [TOM, 7, 0.04, 0.4]])),
  ]);
}

/** Ramène un morceau au volume de la musique de la ville : passer une porte ne doit pas changer le son d'un coup. */
const level = (written: Song, gain: number): Song => ({ ...written, tracks: written.tracks.map((line) => ({ ...line, notes: line.notes.map((note) => ({ ...note, volume: Math.round(note.volume * gain * 1000) / 1000 })) })) });

/** Une musique par lieu public ; chez une entreprise, on garde celle de la ville. */
export const ROOM_SONGS: Readonly<Record<ServiceId, Song>> = {
  home: level(home(), 1.2), center: level(center(), 1.8), hall: level(hall(), 0.8), post: level(post(), 1.05), cafe: level(cafe(), 1.45), workshop: level(workshop(), 1.4),
};

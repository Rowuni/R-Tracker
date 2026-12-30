import type { ServiceId } from '../models/buildings';
import type { Note, Song } from './song';
import { G, MAJOR, above, bars, drops, song, theme, track, type Chord, type Scale } from './score';

const MINOR: Scale = [0, 3, 7];
const [BM, EM, FSM]: readonly Chord[] = [[11, MINOR], [4, MINOR], [6, MINOR]];
const [A, D]: readonly Chord[] = [[9, MAJOR], [2, MAJOR]];
/** Gamme de ré, cinq notes. */
const ON_D: Scale = [2, 4, 6, 9, 11];
const TOM = 4;

/** Notes d'un accord, serrées au-dessus de `low`. */
const voicing = ([root, tones]: Chord, low: number): number[] => tones.map((tone) => above((root + tone) % 12, low)).sort((a, b) => a - b);
/** Un accord joué note à note, dans l'ordre donné. */
const arpeggio = (chords: readonly Chord[], low: number, order: readonly number[], length: number, volume: number): Note[] => bars(chords.length, (bar) => {
  const tones = voicing(chords[bar], low);
  return order.map((step, at) => ({ at, pitch: tones[step % tones.length] + 12 * Math.floor(step / tones.length), length, volume: at % 4 === 0 ? volume * 1.2 : volume }));
});

function hall(): Song {
  const chords = [D, A, BM, FSM, G, D, EM, A, G, A, FSM, BM, G, D, A, D];
  const tune = ['F#5/4 E5/2 D5/2', 'C#5/4 E5/4', 'D5/3 C#5/1 B4/4', 'A4/6 -/2', 'B4/2 D5/2 G5/4', 'F#5/4 D5/4', 'E5/3 F#5/1 G5/2 E5/2', 'D5/4 C#5/4', 'B4/2 D5/2 G5/4', 'A5/4 E5/4', 'F#5/4 C#5/4', 'D5/6 -/2', 'G5/2 F#5/2 E5/2 D5/2', 'E5/4 G5/4', 'E5/4 C#5/4', 'D5/8'];
  return song('Mairie', 80, chords, [
    track('Cor', 'triangle', { attack: 0.06, sustain: 0.45, filter: 1500, vibrato: 5, echo: 0.15 }, theme(tune, 0.17)),
    track('Clavecin', 'sawtooth', { attack: 0.003, filter: 2300, pan: 0.25 }, arpeggio(chords, 62, [0, 1, 2, 3, 4, 3, 2, 1], 1.1, 0.034)),
    track('Cordes', 'sine', { attack: 0.35, sustain: 0.6, vibrato: 5 }, bars(chords.length, (bar) => voicing(chords[bar], 54).map((pitch) => ({ at: 0, pitch, length: 8.2, volume: 0.06 })))),
    track('Contrebasse', 'triangle', { attack: 0.03, sustain: 0.3, filter: 420 }, bars(chords.length, (bar) => [{ at: 0, pitch: above(chords[bar][0], 38), length: 6.5, volume: 0.2 }])),
    track('Carillon', 'sine', { attack: 0.004, echo: 0.45, pan: -0.35 }, bars(chords.length, (bar) => (bar % 8 === 0 ? [[0, 86], [1, 81], [2, 83], [3, 78]].map(([at, pitch]) => ({ at, pitch, length: 3, volume: 0.075 })) : [])).concat(drops(chords, ON_D, [81, 93], { length: 1.6, volume: 0.045, chance: 0.12 }))),
    track('Timbales', 'drums', {}, bars(chords.length, (bar) => (bar % 4 === 3 ? [[4, 0.05], [5, 0.06], [6, 0.08]] : bar % 4 === 0 ? [[0, 0.12]] : []).map(([at, volume]) => ({ at, pitch: TOM, length: 0.5, volume })))),
  ]);
}

/** Ramène un morceau au volume de la musique de la ville : passer une porte ne doit pas changer le son d'un coup. */
const level = (written: Song, gain: number): Song => ({ ...written, tracks: written.tracks.map((line) => ({ ...line, notes: line.notes.map((note) => ({ ...note, volume: Math.round(note.volume * gain * 1000) / 1000 })) })) });

/** Lieux qui ont leur musique ; ailleurs, celle de la ville continue. */
export const ROOM_SONGS: Readonly<Partial<Record<ServiceId, Song>>> = { hall: level(hall(), 0.8) };

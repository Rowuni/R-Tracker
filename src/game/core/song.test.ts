import { describe, expect, it, vi } from 'vitest';
import { PLAIN, SongPlayer, frequencyOf, parseSong, readSong, stepOf, type Song } from './song';
import { CITY_SONG } from './tune';

const SONG: Song = {
  format: 'r-tracker-song', version: 1, name: 'Essai', bpm: 60, division: 2, length: 4,
  tracks: [
    { ...PLAIN, name: 'A', sound: 'sine', notes: [{ at: 0, pitch: 69, length: 1, volume: 0.5 }, { at: 2.5, pitch: 81, length: 1, volume: 0.5 }] },
    { ...PLAIN, name: 'B', sound: 'drums', echo: 0.4, pan: 0.5, filter: 900, notes: [{ at: 1, pitch: 0, length: 1, volume: 1 }] },
  ],
};

/** Faux contexte audio : il retient seulement quand chaque note part, et à quelle hauteur. */
function recorder() {
  const played: { at: number; frequency: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => {
    const self = { gain: param(), frequency: param(), detune: param(), pan: param(), delayTime: param(), type: '', connect: (to: unknown) => to, disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    return self;
  };
  const context = {
    currentTime: 0, sampleRate: 100, createGain: node, createBiquadFilter: node, createStereoPanner: node, createDelay: node, createBufferSource: node,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createOscillator: () => {
      const self = node();
      self.start = vi.fn((at: number) => played.push({ at, frequency: self.frequency.setValueAtTime.mock.calls[0][0] as number }));
      return self;
    },
  };
  return { context: context as unknown as AudioContext, played, clock: context };
}

describe('morceaux', () => {
  it('joue chaque note à son heure, en boucle', () => {
    const { context, played } = recorder();
    const player = new SongPlayer(context, context.createGain(), SONG, 1);
    player.pull(3.9);
    // Un pas dure une demi-seconde, et le morceau quatre pas.
    expect(played.map(({ at }) => at)).toEqual([1, 1.5, 2.25, 3, 3.5]);
    expect(played[0].frequency).toBeCloseTo(440);
    expect(played[2].frequency).toBeCloseTo(880);
  });

  it('tire au sort les notes facultatives et leur hauteur', () => {
    const { context, played } = recorder();
    const song: Song = { ...SONG, tracks: [{ ...SONG.tracks[0], notes: [{ at: 0, pitch: 60, among: [64], length: 1, volume: 0.5, chance: 0.5 }] }] };
    new SongPlayer(context, context.createGain(), song, 0.1).pull(400);
    expect(played.length).toBeGreaterThan(60);
    expect(played.length).toBeLessThan(140);
    expect(new Set(played.map(({ frequency }) => Math.round(frequency)))).toEqual(new Set([60, 64].map((pitch) => Math.round(frequencyOf(pitch)))));
  });

  it('laisse muette une piste coupée, et reprend sans rattraper son retard', () => {
    const { context, played, clock } = recorder();
    const player = new SongPlayer(context, context.createGain(), { ...SONG, tracks: [{ ...SONG.tracks[0], mute: true }, SONG.tracks[1]] }, 0.1);
    clock.currentTime = 100;
    player.pull(102);
    expect(played.map(({ at }) => at)).toEqual([expect.closeTo(100.6) as number]);
  });

  it('relit un fichier enregistré, et ramène les valeurs folles dans leurs bornes', () => {
    expect(parseSong(JSON.stringify(SONG))).toEqual(SONG);
    const wild = readSong({ format: 'r-tracker-song', bpm: 1e9, length: 8, division: 'x', tracks: [{ sound: 'trompette', volume: 50, notes: [{ at: 99, pitch: 500, length: -3, volume: NaN }, null] }] })!;
    expect(wild).toMatchObject({ bpm: 300, division: 2, name: 'Sans titre' });
    expect(wild.tracks[0]).toMatchObject({ sound: 'triangle', volume: 1, notes: [{ pitch: 108, length: 0.05, volume: 0.3 }] });
    expect(wild.tracks[0].notes[0].at).toBeLessThan(8);
  });

  it('refuse ce qui n’est pas un morceau, ou qui est démesuré', () => {
    for (const text of ['', '{', '[]', '{"format":"autre","tracks":[]}', JSON.stringify({ ...SONG, tracks: Array(40).fill(SONG.tracks[0]) })]) expect(parseSong(text)).toBeNull();
    const notes = Array.from({ length: 5000 }, () => SONG.tracks[0].notes[0]);
    expect(readSong({ ...SONG, tracks: [{ ...SONG.tracks[0], notes }] })).toBeNull();
  });

  it('garde la musique de la ville telle qu’elle était', () => {
    expect(readSong(JSON.parse(JSON.stringify(CITY_SONG)))).toEqual(CITY_SONG);
    expect(stepOf(CITY_SONG)).toBeCloseTo(0.36);
    expect(CITY_SONG.length).toBe(32);
  });
});

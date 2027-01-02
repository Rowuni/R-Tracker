import { describe, expect, it, vi } from 'vitest';
import { GameAudio } from './audio';
import { CITY_SONGS, PERIODS, periodAt } from './hours';
import { ROOM_SONGS } from './rooms';
import { midi, theme } from './score';
import { DRUMS, PLAIN, SongPlayer, WAVES, frequencyOf, parseSong, readSong, stepOf, type Song } from './song';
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
    const self = { gain: param(), frequency: param(), detune: param(), pan: param(), delayTime: param(), type: '', setPeriodicWave: vi.fn(), connect: (to: unknown) => to, disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    return self;
  };
  const context = {
    currentTime: 0, sampleRate: 100, createPeriodicWave: vi.fn(() => ({})), createGain: node, createBiquadFilter: node, createStereoPanner: node, createDelay: node, createBufferSource: node,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createOscillator: () => {
      const self = node();
      // L'oscillateur d'un vibrato n'a pas de note à lui : il ne compte pas.
      self.start = vi.fn((at: number) => { for (const [frequency] of self.frequency.setValueAtTime.mock.calls.slice(0, 1) as [number][]) played.push({ at, frequency }); });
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

  it('fait sonner chaque timbre et chaque percussion', () => {
    for (const sound of WAVES) {
      const { context, played } = recorder();
      new SongPlayer(context, context.createGain(), { ...SONG, tracks: [{ ...PLAIN, name: 'A', sound, notes: [{ at: 0, pitch: 69, length: 2, volume: 0.5 }] }] }, 0.1).pull(1);
      expect(played.length, sound).toBeGreaterThan(0);
      // Le métal ajoute ses harmoniques au-dessus de la note.
      expect(Math.min(...played.map(({ frequency }) => frequency)), sound).toBeCloseTo(440);
    }
    const { context } = recorder();
    const hits = vi.spyOn(context, 'createGain');
    const notes = DRUMS.map((_, pitch) => ({ at: 0, pitch, length: 1, volume: 0.5 }));
    const player = new SongPlayer(context, context.createGain(), { ...SONG, tracks: [{ ...PLAIN, name: 'B', sound: 'drums', notes }] }, 0.1);
    const before = hits.mock.calls.length;
    player.pull(1);
    expect(hits.mock.calls.length - before).toBeGreaterThanOrEqual(DRUMS.length);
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

  it('donne une musique à chaque moment de la vraie journée', () => {
    expect([0, 5, 6, 11, 12, 17, 18, 23].map(periodAt)).toEqual(['night', 'night', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
    expect(CITY_SONGS.afternoon).toBe(CITY_SONG);
    // Le compositeur doit pouvoir les ouvrir sans rien y changer.
    for (const period of PERIODS) expect(readSong(JSON.parse(JSON.stringify(CITY_SONGS[period])))).toEqual(CITY_SONGS[period]);
  });

  it('la musique d’un lieu s’ouvre dans le compositeur', () => {
    for (const song of Object.values(ROOM_SONGS)) {
      expect(readSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
      for (const { notes } of song.tracks) expect(notes.every(({ at }) => at >= 0 && at < song.length)).toBe(true);
    }
    expect(new Set(Object.values(ROOM_SONGS).map(({ name }) => name)).size).toBe(Object.keys(ROOM_SONGS).length);
  });

  it('lit un thème écrit en lettres, et refuse une mesure fausse', () => {
    expect([midi('A4'), midi('F#5'), midi('Bb4')]).toEqual([69, 78, 70]);
    expect(theme(['C5/2 -/2 E5/4'], 0.2).map(({ at, pitch, length }) => [at, pitch, length])).toEqual([[0, 72, 2], [4, 76, 4]]);
    expect(() => theme(['C5/2'], 0.2)).toThrow('Mesure 1');
    expect(() => midi('H2')).toThrow('illisible');
  });

  it('change de musique quand l’heure tourne, et garde celle que l’on a choisie', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 11, 59, 50) });
    const { context, clock } = recorder();
    const real = { ...context, state: 'running', destination: {}, resume: vi.fn(), suspend: vi.fn(), close: vi.fn() };
    vi.stubGlobal('AudioContext', function AudioContext() { return Object.defineProperty(real, 'currentTime', { get: () => clock.currentTime, configurable: true }); });
    const audio = new GameAudio();
    const wait = (seconds: number) => { for (let i = 0; i < seconds * 5; i++) { clock.currentTime += 0.2; vi.advanceTimersByTime(200); } };
    try {
      audio.unlock();
      wait(2);
      expect(audio.playing).toBe(CITY_SONGS.morning);
      wait(12);
      expect(audio.playing).toBe(CITY_SONGS.afternoon);
      audio.enter('cafe');
      wait(1);
      expect(audio.playing).toBe(CITY_SONGS.afternoon);
      audio.enter('hall');
      wait(1);
      expect(audio.playing).toBe(ROOM_SONGS.hall);
      audio.enter(null);
      wait(1);
      expect(audio.playing).toBe(CITY_SONGS.afternoon);
      audio.setSong(CITY_SONGS.night);
      wait(1);
      expect(audio.playing).toBe(CITY_SONGS.night);
      audio.setSong(SONG);
      audio.enter('hall');
      wait(1);
      expect(audio.playing).toBe(SONG);
      audio.enter(null);
      audio.setSong(null);
      wait(1);
      expect(audio.playing).toBe(CITY_SONGS.afternoon);
    } finally {
      audio.dispose();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('garde la musique de la ville telle qu’elle était', () => {
    expect(readSong(JSON.parse(JSON.stringify(CITY_SONG)))).toEqual(CITY_SONG);
    expect(stepOf(CITY_SONG)).toBeCloseTo(0.36);
    expect(CITY_SONG.length).toBe(32);
  });
});

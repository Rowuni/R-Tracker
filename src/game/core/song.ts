/** Un morceau est une liste de notes, jouées par des sons fabriqués à la volée. Ce fichier ne dépend de rien : le compositeur l'utilise tel quel. */

const SIMPLE = ['sine', 'triangle', 'square', 'sawtooth'] as const;
export const WAVES = [...SIMPLE, 'piano', 'metal'] as const;
type Wave = (typeof WAVES)[number];
/** Percussions, dans l'ordre de leur numéro : la hauteur d'une note de batterie. */
export const DRUMS = ['kick', 'snare', 'clap', 'hat', 'tom', 'anvil', 'steam'] as const;

export interface Note {
  /** Départ, en pas depuis le début ; une fraction décale légèrement la note. */
  at: number;
  /** Hauteur MIDI (60 : do du milieu), ou numéro de percussion. */
  pitch: number;
  /** Durée, en pas. */
  length: number;
  /** De 0 à 1. */
  volume: number;
  /** Probabilité d'être jouée à chaque passage : 1, toujours. */
  chance?: number;
  /** Autres hauteurs possibles : l'une d'elles, ou `pitch`, est tirée au sort à chaque passage. */
  among?: readonly number[];
}

export interface Track {
  name: string;
  sound: Wave | 'drums';
  volume: number;
  mute?: boolean;
  /** Secondes pour atteindre la pleine puissance. */
  attack: number;
  /** 0 : la note s'éteint dès qu'elle est jouée, comme une corde pincée. 1 : elle tient jusqu'au bout. */
  sustain: number;
  /** Fréquence atteinte à la fin de la note, par rapport au début : 1, elle ne glisse pas. */
  slide: number;
  /** Coupe les aigus au-dessus de cette fréquence, en Hz ; 0 : rien n'est coupé. */
  filter: number;
  /** Tremblement de la hauteur, en centièmes de demi-ton. */
  vibrato: number;
  /** Part du son renvoyée en écho, de 0 à 0,8. */
  echo: number;
  /** De -1, à gauche, à 1, à droite. */
  pan: number;
  notes: readonly Note[];
}

export interface Song {
  format: 'r-tracker-song';
  version: 1;
  name: string;
  bpm: number;
  /** Pas par temps : 2 pour des croches, 4 pour des doubles croches. */
  division: number;
  /** Longueur du morceau, en pas ; ensuite il recommence. */
  length: number;
  tracks: readonly Track[];
}

/** Au-delà, un fichier est refusé : il ferait ramer le jeu. */
const LIMITS = { tracks: 16, notes: 4000, length: 4096 } as const;

export const PLAIN: Omit<Track, 'name' | 'sound' | 'notes'> = { volume: 1, attack: 0.02, sustain: 0, slide: 1, filter: 0, vibrato: 0, echo: 0, pan: 0 };
export const stepOf = ({ bpm, division }: Pick<Song, 'bpm' | 'division'>): number => 60 / bpm / division;
export const frequencyOf = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const within = (value: unknown, low: number, high: number, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);
const words = (value: unknown, fallback: string): string => (typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 80) : fallback);

/** Ramène chaque valeur dans des bornes sûres ; null si ce n'est pas un morceau. */
export function readSong(value: unknown): Song | null {
  if (!isRecord(value) || value.format !== 'r-tracker-song' || !Array.isArray(value.tracks) || value.tracks.length > LIMITS.tracks) return null;
  const length = Math.round(within(value.length, 1, LIMITS.length, 32));
  let total = 0;
  const tracks = value.tracks.filter(isRecord).map((track, i): Track => {
    const sound = WAVES.find((wave) => wave === track.sound) ?? (track.sound === 'drums' ? 'drums' : 'triangle');
    const [low, high] = sound === 'drums' ? [0, DRUMS.length - 1] : [12, 108];
    const notes = (Array.isArray(track.notes) ? track.notes : []).filter(isRecord).map((note): Note => ({
      at: within(note.at, 0, length - 1e-6, 0),
      pitch: within(note.pitch, low, high, low),
      length: within(note.length, 0.05, length, 1),
      volume: within(note.volume, 0, 1, 0.3),
      ...(note.chance === undefined ? {} : { chance: within(note.chance, 0, 1, 1) }),
      ...(Array.isArray(note.among) && note.among.length > 0 ? { among: note.among.slice(0, 24).map((pitch) => within(pitch, low, high, low)) } : {}),
    }));
    total += notes.length;
    return {
      name: words(track.name, `Piste ${i + 1}`), sound, notes,
      volume: within(track.volume, 0, 1, PLAIN.volume), attack: within(track.attack, 0.001, 2, PLAIN.attack), sustain: within(track.sustain, 0, 1, PLAIN.sustain),
      slide: within(track.slide, 0.1, 8, PLAIN.slide), filter: within(track.filter, 0, 20_000, PLAIN.filter), vibrato: within(track.vibrato, 0, 200, PLAIN.vibrato),
      echo: within(track.echo, 0, 0.8, PLAIN.echo), pan: within(track.pan, -1, 1, PLAIN.pan), ...(track.mute === true ? { mute: true } : {}),
    };
  });
  if (total > LIMITS.notes) return null;
  return { format: 'r-tracker-song', version: 1, name: words(value.name, 'Sans titre'), bpm: within(value.bpm, 20, 300, 90), division: Math.round(within(value.division, 1, 8, 2)), length, tracks };
}

export function parseSong(text: string): Song | null {
  try {
    return readSong(JSON.parse(text));
  } catch {
    return null;
  }
}

const SILENCE = 0.0001;
const hisses = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Une seconde de bruit, la matière des percussions. */
function hissOf(context: BaseAudioContext): AudioBuffer {
  let buffer = hisses.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hisses.set(context, buffer);
  }
  return buffer;
}

function hiss(context: BaseAudioContext, output: AudioNode, at: number, length: number, volume: number, type: BiquadFilterType, frequency: number): void {
  const [source, filter, gain] = [context.createBufferSource(), context.createBiquadFilter(), context.createGain()];
  source.buffer = hissOf(context);
  filter.type = type;
  filter.frequency.value = frequency;
  gain.gain.setValueAtTime(Math.max(SILENCE, volume), at);
  gain.gain.exponentialRampToValueAtTime(SILENCE, at + length);
  source.connect(filter).connect(gain).connect(output);
  source.start(at, Math.random() * 0.5);
  source.stop(at + length + 0.02);
}

function thump(context: BaseAudioContext, output: AudioNode, at: number, length: number, volume: number, from: number, to: number): void {
  const [oscillator, gain] = [context.createOscillator(), context.createGain()];
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(Math.max(SILENCE, volume), at);
  gain.gain.exponentialRampToValueAtTime(SILENCE, at + length);
  oscillator.connect(gain).connect(output);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

type Harmonic = readonly [ratio: number, volume: number];

/** Du métal frappé : ses harmoniques ne tombent pas juste, et les plus aigus s'éteignent d'abord. */
function ring(context: BaseAudioContext, output: AudioNode, frequency: number, at: number, seconds: number, volume: number, partials: readonly Harmonic[]): void {
  for (const [ratio, share] of partials) {
    const [oscillator, gain] = [context.createOscillator(), context.createGain()];
    const end = at + seconds / Math.sqrt(ratio);
    oscillator.frequency.setValueAtTime(Math.min(frequency * ratio, 16_000), at);
    gain.gain.setValueAtTime(SILENCE, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(SILENCE, volume * share), at + 0.002);
    gain.gain.exponentialRampToValueAtTime(SILENCE, end);
    oscillator.connect(gain).connect(output);
    oscillator.start(at);
    oscillator.stop(end + 0.02);
  }
}

const strings = new WeakMap<BaseAudioContext, PeriodicWave>();
function stringOf(context: BaseAudioContext): PeriodicWave {
  let wave = strings.get(context);
  if (!wave) {
    const harmonics = [0, 1, 0.55, 0.32, 0.24, 0.13, 0.09, 0.02, 0.05, 0.03, 0.02];
    wave = context.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
    strings.set(context, wave);
  }
  return wave;
}

/** Un son vif qui s'assourdit, plus long dans les graves, étouffé quand on lâche la touche. */
function press(context: BaseAudioContext, output: AudioNode, pitch: number, at: number, seconds: number, volume: number): void {
  const frequency = frequencyOf(pitch);
  const [felt, gain] = [context.createBiquadFilter(), context.createGain()];
  const [end, fade] = [at + seconds, 0.75 * 2 ** ((60 - pitch) / 22)];
  felt.type = 'lowpass';
  // Une touche enfoncée plus fort sonne plus clair.
  felt.frequency.setValueAtTime(Math.min(9000, frequency * 3 + 1200 + volume * 9000), at);
  felt.frequency.exponentialRampToValueAtTime(Math.min(4000, frequency * 1.6 + 350), at + Math.max(0.3, fade));
  gain.gain.setValueAtTime(SILENCE, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(SILENCE, volume), at + 0.005);
  gain.gain.setTargetAtTime(0, at + 0.006, fade);
  gain.gain.setTargetAtTime(0, end, 0.07);
  // Deux cordes à peine désaccordées, comme sur un vrai piano.
  for (const detune of [-2.5, 2.5]) {
    const string = context.createOscillator();
    string.setPeriodicWave(stringOf(context));
    string.frequency.setValueAtTime(frequency, at);
    string.detune.value = detune;
    string.connect(felt);
    string.start(at);
    string.stop(end + 0.45);
  }
  felt.connect(gain).connect(output);
}

function strike(context: BaseAudioContext, output: AudioNode, drum: number, at: number, volume: number): void {
  switch (DRUMS[Math.round(drum)]) {
    case 'kick': thump(context, output, at, 0.22, volume, 130, 42); break;
    case 'snare': hiss(context, output, at, 0.16, volume * 0.7, 'highpass', 1400); thump(context, output, at, 0.1, volume * 0.5, 210, 150); break;
    case 'clap': [0, 0.012, 0.026].forEach((late) => hiss(context, output, at + late, late === 0.026 ? 0.14 : 0.02, volume * 0.8, 'bandpass', 1500)); break;
    case 'tom': thump(context, output, at, 0.3, volume, 190, 85); break;
    case 'anvil': ring(context, output, 620, at, 0.7, volume * 0.6, [[1, 1], [2.32, 0.7], [3.86, 0.5], [6.1, 0.35]]); hiss(context, output, at, 0.04, volume * 0.5, 'bandpass', 3200); break;
    case 'steam': hiss(context, output, at, 0.55, volume * 0.4, 'bandpass', 4200); break;
    default: hiss(context, output, at, 0.05, volume * 0.5, 'highpass', 7000);
  }
}

/** Exportées pour le compositeur, qui fait entendre une note seule. */
export function sing(context: BaseAudioContext, output: AudioNode, { sound, attack, sustain, slide, vibrato }: Track, pitch: number, at: number, seconds: number, volume: number): void {
  if (volume <= 0) return;
  if (sound === 'drums') {
    strike(context, output, pitch, at, volume);
    return;
  }
  // Deux cordes par touche : moitié moins fort chacune.
  if (sound === 'piano') {
    press(context, output, pitch, at, seconds, volume * 0.5);
    return;
  }
  if (sound === 'metal') {
    ring(context, output, frequencyOf(pitch), at, Math.max(0.12, seconds), volume, [[1, 1], [2.76, 0.4], [5.4, 0.18]]);
    return;
  }
  const [oscillator, gain] = [context.createOscillator(), context.createGain()];
  const frequency = frequencyOf(pitch);
  const end = at + seconds;
  const full = at + Math.min(attack, seconds / 4);
  oscillator.type = sound;
  oscillator.frequency.setValueAtTime(frequency, at);
  if (slide !== 1) oscillator.frequency.exponentialRampToValueAtTime(frequency * slide, end);
  gain.gain.setValueAtTime(SILENCE, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(SILENCE, volume), full);
  if (sustain > 0) gain.gain.setValueAtTime(Math.max(SILENCE, volume), full + (end - full) * sustain * 0.95);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  if (vibrato > 0) {
    const [wobble, depth] = [context.createOscillator(), context.createGain()];
    wobble.frequency.value = 5.5;
    depth.gain.value = vibrato;
    wobble.connect(depth).connect(oscillator.detune);
    wobble.start(at);
    wobble.stop(end + 0.05);
  }
  oscillator.connect(gain).connect(output);
  oscillator.start(at);
  oscillator.stop(end + 0.05);
}

/** Sortie d'une piste : son filtre, sa place entre les deux oreilles et son écho. */
export function lineOf(context: BaseAudioContext, output: AudioNode, { filter, pan, echo }: Track, step: number): GainNode {
  const input = context.createGain();
  let last: AudioNode = input;
  if (filter > 0) {
    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = filter;
    last = last.connect(low);
  }
  if (pan !== 0) {
    const side = context.createStereoPanner();
    side.pan.value = pan;
    last = last.connect(side);
  }
  last.connect(output);
  if (echo > 0) {
    const [delay, back] = [context.createDelay(4), context.createGain()];
    delay.delayTime.value = Math.min(3.9, step * 1.5);
    back.gain.value = echo;
    last.connect(delay).connect(back);
    back.connect(delay);
    back.connect(output);
  }
  return input;
}

/** Joue un morceau en boucle : on lui demande régulièrement de préparer les prochaines notes. */
export class SongPlayer {
  readonly step: number;
  private readonly context: BaseAudioContext;
  private readonly output: GainNode;
  readonly song: Song;
  private readonly lines: readonly GainNode[];
  private readonly sheet: readonly (readonly [number, Note])[][];
  private cursor: number;
  private due: number;

  constructor(context: BaseAudioContext, output: AudioNode, song: Song, start = context.currentTime + 0.1, from = 0) {
    this.context = context;
    this.song = song;
    this.step = stepOf(song);
    this.output = context.createGain();
    this.output.connect(output);
    this.lines = song.tracks.map((track) => lineOf(context, this.output, track, this.step));
    const sheet: [number, Note][][] = Array.from({ length: song.length }, () => []);
    song.tracks.forEach((track, i) => { if (!track.mute) for (const note of track.notes) if (note.at < song.length) sheet[Math.floor(note.at)].push([i, note]); });
    this.sheet = sheet;
    this.cursor = from;
    this.due = start;
  }

  /** Prépare tout ce qui commence avant cet instant. */
  pull(until: number): void {
    // La fenêtre était cachée : on reprend maintenant, sans rejouer ce qui a été manqué.
    if (this.due < this.context.currentTime) this.due = this.context.currentTime + 0.1;
    while (this.due < until) {
      for (const [i, note] of this.sheet[this.cursor % this.song.length]) this.play(i, note, this.due + (note.at % 1) * this.step);
      this.cursor++;
      this.due += this.step;
    }
  }

  private play(i: number, { pitch, among, chance = 1, length, volume }: Note, at: number): void {
    if (chance < 1 && Math.random() >= chance) return;
    const choices = among ? [pitch, ...among] : [pitch];
    const track = this.song.tracks[i];
    sing(this.context, this.lines[i], track, choices[Math.floor(Math.random() * choices.length)], at, length * this.step, volume * track.volume);
  }

  /** Pas joué à cet instant, avec sa fraction. */
  position(now = this.context.currentTime): number {
    return (((this.cursor - (this.due - now) / this.step) % this.song.length) + this.song.length) % this.song.length;
  }

  /** Coupe le son, notes déjà lancées comprises ; `fade` : en combien de secondes il s'éteint. */
  stop(fade = 0.1): void {
    this.output.gain.setTargetAtTime(0, this.context.currentTime, fade / 5);
    setTimeout(() => this.output.disconnect(), fade * 2000);
  }
}

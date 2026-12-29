/** Sons et musique fabriqués à la volée : aucun fichier audio. */

type Sound = 'step' | 'jump' | 'pick' | 'open' | 'close' | 'talk' | 'success' | 'splash' | 'quack' | 'knock' | 'build' | 'sniff' | 'paper' | 'whistle' | 'boom' | 'door' | 'thud';

/** Gamme pentatonique : deux notes au hasard sonnent toujours bien ensemble. */
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];
const CHORDS = [[130.81, 196, 329.63], [110, 164.81, 261.63], [87.31, 130.81, 220], [98, 146.83, 246.94]];

export class GameAudio {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private musicOutput: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private beat = 0;
  private nextBeat = 0;
  private sound = true;
  private music = true;
  private quiet = false;
  private soft = false;
  /** Moteur de la voiture que l'on conduit : une boucle d'explosions douces, et le souffle de la route. */
  private motor: { hum: AudioBufferSourceNode; road: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; wind: GainNode; muscle: boolean } | null = null;
  private readonly loops = new Map<string, AudioBuffer>();

  /** Un navigateur n'autorise le son qu'après un geste. */
  unlock(): void {
    if (this.context) {
      if (this.context.state === 'suspended' && !this.quiet) void this.context.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    this.context = new AudioContext();
    this.output = this.context.createGain();
    this.output.gain.value = 0.5;
    this.output.connect(this.context.destination);
    this.musicOutput = this.context.createGain();
    this.musicOutput.gain.value = this.volume;
    this.musicOutput.connect(this.context.destination);
    this.nextBeat = this.context.currentTime + 0.4;
    this.timer = setInterval(() => this.compose(), 200);
  }

  private get volume(): number {
    return this.music ? (this.soft ? 0.08 : 0.16) : 0;
  }

  private balance(): void {
    if (this.context && this.musicOutput) this.musicOutput.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.4);
  }

  /** Pendant une lecture, la musique continue, moins fort. */
  soften(soft: boolean): void {
    this.soft = soft;
    this.balance();
  }

  configure({ sound, music }: { sound: boolean; music: boolean }): void {
    this.sound = sound;
    this.music = music;
    this.balance();
  }

  /** Fenêtre cachée : silence. */
  suspend(quiet: boolean): void {
    this.quiet = quiet;
    if (!this.context) return;
    void (quiet ? this.context.suspend() : this.context.resume());
  }

  private tone(frequency: number, start: number, length: number, volume: number, type: OscillatorType = 'sine', slide = 1, output = this.output): void {
    if (!this.context || !output) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const at = Math.max(start, this.context.currentTime);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    if (slide !== 1) oscillator.frequency.exponentialRampToValueAtTime(frequency * slide, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.02, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(output);
    oscillator.start(at);
    oscillator.stop(at + length + 0.05);
  }

  private noise(length: number, volume: number, cutoff: number): void {
    if (!this.context || !this.output) return;
    const { sampleRate, currentTime } = this.context;
    const buffer = this.context.createBuffer(1, Math.ceil(sampleRate * length), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.output);
    source.start(currentTime);
  }

  play(name: Sound): void {
    if (!this.sound || !this.context || this.quiet) return;
    const now = this.context.currentTime;
    switch (name) {
      case 'step': this.noise(0.06, 0.12, 500 + Math.random() * 300); break;
      case 'jump': this.tone(260, now, 0.18, 0.16, 'triangle', 1.9); break;
      case 'pick': [660, 880, 1320].forEach((f, i) => this.tone(f, now + i * 0.06, 0.16, 0.18, 'triangle')); break;
      case 'open': this.tone(392, now, 0.14, 0.14, 'triangle'); this.tone(587, now + 0.08, 0.18, 0.14, 'triangle'); break;
      case 'close': this.tone(523, now, 0.12, 0.12, 'triangle'); this.tone(349, now + 0.07, 0.16, 0.12, 'triangle'); break;
      case 'talk': this.tone(420 + Math.random() * 260, now, 0.055, 0.07, 'square', 0.9); break;
      case 'success': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, now + i * 0.1, 0.45, 0.2, 'triangle')); break;
      case 'splash': this.noise(0.35, 0.1, 900); break;
      case 'quack': this.tone(620, now, 0.09, 0.14, 'sawtooth', 0.7); this.tone(560, now + 0.13, 0.1, 0.14, 'sawtooth', 0.65); break;
      case 'knock': [0, 0.14, 0.28].forEach((d) => this.tone(150, now + d, 0.07, 0.4, 'sine', 0.6)); break;
      case 'sniff': [0, 0.13, 0.3].forEach((d) => setTimeout(() => this.noise(0.09, 0.28, 2600), d * 1000)); break;
      case 'paper': this.noise(0.22, 0.2, 3200); break;
      case 'whistle': this.tone(620 + Math.random() * 180, now, 0.85, 0.07, 'sine', 3.1); this.noise(0.5, 0.06, 2400); break;
      case 'boom':
        // Le coup, son écho dans la baie, puis le crépitement.
        this.noise(0.9, 0.95, 260);
        this.tone(74, now, 0.5, 0.5, 'sine', 0.45);
        setTimeout(() => this.noise(1.1, 0.25, 170), 260);
        for (let i = 0; i < 14; i++) setTimeout(() => this.noise(0.035, 0.1 + Math.random() * 0.12, 5200), 220 + Math.random() * 900);
        break;
      case 'door': this.noise(0.12, 0.4, 420); this.tone(110, now, 0.1, 0.25, 'sine', 0.6); break;
      case 'thud': this.noise(0.18, 0.5, 300); this.tone(90, now, 0.14, 0.35, 'sine', 0.5); break;
      case 'build': [196, 262, 330, 392].forEach((f, i) => this.tone(f, now + i * 0.09, 0.2, 0.18, 'square', 1.02)); break;
    }
  }

  /** Une seconde de moteur au ralenti, sans raccord audible : des bouffées graves et arrondies, jamais une note aiguë tenue. */
  private engineLoop(muscle: boolean): AudioBuffer {
    const { sampleRate } = this.context!;
    const buffer = this.context!.createBuffer(1, sampleRate, sampleRate);
    const data = buffer.getChannelData(0);
    // Un V8 ne bat pas régulièrement : c'est ce qui le fait ronronner.
    const beats = muscle ? [1, 0.62, 0.88, 0.7, 0.96, 0.58, 0.82, 0.74] : [1, 0.94, 0.98, 0.92];
    const cycles = muscle ? 4 : 7;
    const [pitch, fade] = muscle ? [52, 15] : [68, 24];
    const count = beats.length * cycles;
    for (let k = 0; k < count; k++) {
      const start = (k * sampleRate) / count;
      const length = Math.floor(sampleRate * 0.24);
      for (let i = 0; i < length; i++) {
        const time = i / sampleRate;
        // Attaque de quelques millisecondes : pas de claquement.
        const shape = (1 - Math.exp(-time * 260)) * Math.exp(-time * fade);
        const wave = Math.sin(2 * Math.PI * pitch * time) + 0.35 * Math.sin(2 * Math.PI * pitch * 2 * time + 0.6) + 0.12 * Math.sin(2 * Math.PI * pitch * 3 * time);
        data[Math.floor(start + i) % sampleRate] += wave * shape * beats[k % beats.length];
      }
    }
    const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    for (let i = 0; i < data.length; i++) data[i] /= peak;
    return buffer;
  }

  /** Bruit brun de deux secondes : le vent et les pneus. */
  private roadLoop(): AudioBuffer {
    const { sampleRate } = this.context!;
    const length = sampleRate * 2;
    const buffer = this.context!.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
      data[i] = last;
    }
    // Le début et la fin se rejoignent en fondu.
    const seam = Math.floor(sampleRate * 0.2);
    for (let i = 0; i < seam; i++) data[length - seam + i] = (data[length - seam + i] * (seam - i) + data[i] * i) / seam;
    const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    for (let i = 0; i < length; i++) data[i] /= peak;
    return buffer;
  }

  private loop(name: string, make: () => AudioBuffer): AudioBufferSourceNode {
    let buffer = this.loops.get(name);
    if (!buffer) {
      buffer = make();
      this.loops.set(name, buffer);
    }
    const source = this.context!.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  /** Allume, règle ou coupe le moteur. `effort` : de 0, au ralenti, à 1. */
  engine(effort: number | null, muscle = false): void {
    const { context, output } = this;
    if (effort === null || !this.sound || !context || !output || this.quiet) {
      if (!this.motor || !context) return;
      const { hum, road, gain, wind } = this.motor;
      gain.gain.setTargetAtTime(0, context.currentTime, 0.12);
      wind.gain.setTargetAtTime(0, context.currentTime, 0.12);
      hum.stop(context.currentTime + 0.7);
      road.stop(context.currentTime + 0.7);
      this.motor = null;
      return;
    }
    if (!this.motor) {
      const [filter, gain, wind] = [context.createBiquadFilter(), context.createGain(), context.createGain()];
      const [hum, road] = [this.loop(muscle ? 'v8' : 'city', () => this.engineLoop(muscle)), this.loop('road', () => this.roadLoop())];
      filter.type = 'lowpass';
      filter.Q.value = 0.3;
      gain.gain.value = wind.gain.value = 0;
      hum.connect(filter).connect(gain).connect(output);
      road.connect(wind).connect(output);
      this.motor = { hum, road, filter, gain, wind, muscle };
    }
    const { hum, filter, gain, wind } = this.motor;
    // Quatre rapports : le régime monte, retombe un peu, et repart, sans jamais hurler.
    const gear = Math.min(3, Math.floor(effort * 4));
    const revs = effort * 4 - gear;
    const at = context.currentTime;
    hum.playbackRate.setTargetAtTime(0.8 + gear * 0.16 + revs * (gear === 0 ? 0.6 : 0.42), at, 0.18);
    filter.frequency.setTargetAtTime((muscle ? 170 : 210) + effort * (muscle ? 260 : 220) + revs * 60, at, 0.15);
    gain.gain.setTargetAtTime((muscle ? 0.13 : 0.075) * (0.65 + effort * 0.35), at, 0.15);
    wind.gain.setTargetAtTime(effort ** 1.6 * 0.06, at, 0.25);
  }

  /** Quelques mesures d'avance, tirées au sort sur une grille d'accords calme. */
  private compose(): void {
    if (!this.context || !this.musicOutput || !this.music || this.quiet || this.context.state !== 'running') return;
    if (this.nextBeat < this.context.currentTime) this.nextBeat = this.context.currentTime + 0.1;
    while (this.nextBeat < this.context.currentTime + 0.6) {
      const bar = Math.floor(this.beat / 8);
      const chord = CHORDS[bar % CHORDS.length];
      const at = this.nextBeat;
      if (this.beat % 8 === 0) chord.forEach((f, i) => this.tone(f, at + i * 0.03, 2.6, 0.32, 'sine', 1, this.musicOutput));
      if (this.beat % 2 === 0 && Math.random() < 0.62) this.tone(SCALE[Math.floor(Math.random() * SCALE.length)], at, 0.7, 0.26, 'triangle', 1, this.musicOutput);
      else if (Math.random() < 0.18) this.tone(SCALE[4 + Math.floor(Math.random() * 5)], at, 0.4, 0.14, 'sine', 1, this.musicOutput);
      this.beat++;
      this.nextBeat += 0.36;
    }
  }

  dispose(): void {
    this.engine(null);
    if (this.timer) clearInterval(this.timer);
    void this.context?.close();
    this.context = null;
  }
}
